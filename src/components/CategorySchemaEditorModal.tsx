import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  CATEGORY_FIELD_TYPES,
  CATEGORY_SCHEMA_PRESETS,
  applyPresetToCategorySchema,
  createDefaultCategorySchema,
  createDefaultTableColumns,
  getEffectiveCategorySchema,
} from '../utils/categorySchemaConfig';
import type {
  CategoryCustomFieldDefinition,
  CategoryCustomFieldType,
  CategorySchemaConfig,
  CategoryStandardFieldsConfig,
  CategoryTableColumnConfig,
  InventoryCategoryRecord,
} from '../types/inventory';
import { STATUS_COLOR_META } from '../types/inventory';
import { getStatusIconComponent } from './StatusIndicator';
import { useNotification } from './NotificationProvider';

interface CategorySchemaEditorModalProps {
  open: boolean;
  onClose: () => void;
  categories: InventoryCategoryRecord[];
  initialCategoryId?: string;
  categorySchemas: Record<string, CategorySchemaConfig>;
  isPrimaryAdmin: boolean;
  onSaveSchema: (
    categoryId: string,
    schema: CategorySchemaConfig,
  ) => Promise<void>;
  onResetSchema?: (
    categoryId: string,
    categoryRecord?: InventoryCategoryRecord | null,
  ) => Promise<void>;
}

type EditorTab = 'inputs' | 'table' | 'preview';

const ALIGN_TEXT_CLASS: Record<'left' | 'center' | 'right', string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

export function CategorySchemaEditorModal({
  open,
  onClose,
  categories,
  initialCategoryId,
  categorySchemas,
  isPrimaryAdmin,
  onSaveSchema,
  onResetSchema,
}: CategorySchemaEditorModalProps) {
  const { notifySuccess, notifyError, notifyWarning } = useNotification();

  const [selectedCatId, setSelectedCatId] = useState<string>(
    initialCategoryId || categories[0]?.slug || 'ht',
  );

  const [activeTab, setActiveTab] = useState<EditorTab>('inputs');
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);

  // Active category record
  const currentCategoryRecord = useMemo(() => {
    return (
      categories.find((c) => c.slug.toLowerCase() === selectedCatId.toLowerCase()) ??
      categories.find((c) => c.id.toLowerCase() === selectedCatId.toLowerCase()) ??
      categories[0] ??
      null
    );
  }, [categories, selectedCatId]);

  // Working draft state
  const [draftSchema, setDraftSchema] = useState<CategorySchemaConfig>(() =>
    getEffectiveCategorySchema(selectedCatId, categorySchemas, currentCategoryRecord),
  );

  const latestPropsRef = useRef({ categorySchemas, categories });
  latestPropsRef.current = { categorySchemas, categories };
  const initializedSelectionKeyRef = useRef<string>('');

  // Sync selected category when modal opens with a target category
  useEffect(() => {
    if (!open) {
      initializedSelectionKeyRef.current = '';
      return;
    }
    const targetCat = initialCategoryId || latestPropsRef.current.categories[0]?.slug || 'ht';
    setSelectedCatId((prev) => (prev !== targetCat ? targetCat : prev));
    setActiveTab('inputs');
  }, [open, initialCategoryId]);

  // Initialize draft only when modal opens or active category changes (do not overwrite unsaved edits on snapshot)
  useEffect(() => {
    if (!open) return;
    const key = selectedCatId.toLowerCase();
    if (initializedSelectionKeyRef.current === key) return;
    initializedSelectionKeyRef.current = key;
    const { categorySchemas: curSchemas, categories: curCats } = latestPropsRef.current;
    const cat =
      curCats.find((c) => c.slug.toLowerCase() === key) ??
      curCats.find((c) => c.id.toLowerCase() === key) ??
      null;
    const eff = getEffectiveCategorySchema(selectedCatId, curSchemas, cat);
    setDraftSchema(eff);
  }, [selectedCatId, open]);

  // Escape key handler
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving && !resetting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, saving, resetting, onClose]);

  // Visual meta
  const visualColor = currentCategoryRecord
    ? STATUS_COLOR_META[currentCategoryRecord.warna] ?? STATUS_COLOR_META.blue
    : STATUS_COLOR_META.blue;
  const VisualIcon = getStatusIconComponent(currentCategoryRecord?.ikon);

  // Standard fields change helper
  const updateStandardField = <K extends keyof CategoryStandardFieldsConfig>(
    key: K,
    patch: Partial<CategoryStandardFieldsConfig[K]>,
  ) => {
    setDraftSchema((prev) => ({
      ...prev,
      standardFields: {
        ...prev.standardFields,
        [key]: {
          ...prev.standardFields[key],
          ...patch,
        },
      },
    }));
  };

  // Add custom field
  const handleAddCustomField = () => {
    const nextOrder =
      draftSchema.customFields.reduce((max, f) => Math.max(max, f.order), 0) + 1;
    const newId = `field_${Date.now().toString(36).slice(-5)}`;
    const newField: CategoryCustomFieldDefinition = {
      id: newId,
      label: `Kolom Kustom ${draftSchema.customFields.length + 1}`,
      type: 'text',
      placeholder: 'Masukkan data...',
      hint: '',
      required: false,
      options: ['Opsi 1', 'Opsi 2', 'Opsi 3'],
      defaultValue: '',
      unit: '',
      showInTable: true,
      showInFilter: true,
      showInExport: true,
      tableColumnLabel: `Kolom ${draftSchema.customFields.length + 1}`,
      tableColumnWidth: 'auto',
      order: nextOrder,
    };

    setDraftSchema((prev) => {
      const nextCustom = [...prev.customFields, newField];
      const baseCols =
        prev.tableColumns.length > 0
          ? [...prev.tableColumns]
          : createDefaultTableColumns(prev.categoryId, []);
      const newCol: CategoryTableColumnConfig = {
        columnKey: `custom_${newField.id}`,
        label: newField.tableColumnLabel || newField.label,
        visible: newField.showInTable,
        order: baseCols.length + 1,
        align: newField.type === 'number' || newField.type === 'currency' ? 'right' : 'left',
        isCustomField: true,
        customFieldId: newField.id,
      };
      const aksiIdx = baseCols.findIndex((c) => c.columnKey === 'aksi');
      if (aksiIdx >= 0) {
        baseCols.splice(aksiIdx, 0, newCol);
      } else {
        baseCols.push(newCol);
      }
      const nextCols = baseCols.map((c, idx) => ({ ...c, order: idx + 1 }));
      return {
        ...prev,
        customFields: nextCustom,
        tableColumns: nextCols,
      };
    });
  };

  // Update custom field
  const handleUpdateCustomField = (
    fieldId: string,
    patch: Partial<CategoryCustomFieldDefinition>,
  ) => {
    setDraftSchema((prev) => {
      const nextCustom = prev.customFields.map((f) => {
        if (f.id !== fieldId) return f;
        const updated = { ...f, ...patch };
        if (patch.label && (!f.tableColumnLabel || f.tableColumnLabel === f.label)) {
          updated.tableColumnLabel = patch.label;
        }
        return updated;
      });

      // Synchronize label with tableColumns if label changed
      const nextTableCols = prev.tableColumns.map((col) => {
        if (col.customFieldId === fieldId) {
          const matched = nextCustom.find((f) => f.id === fieldId);
          return {
            ...col,
            label: matched?.tableColumnLabel || matched?.label || col.label,
            visible: matched ? matched.showInTable : col.visible,
          };
        }
        return col;
      });

      return {
        ...prev,
        customFields: nextCustom,
        tableColumns: nextTableCols,
      };
    });
  };

  // Remove custom field
  const handleDeleteCustomField = (fieldId: string) => {
    setDraftSchema((prev) => {
      const nextCustom = prev.customFields.filter((f) => f.id !== fieldId);
      const nextTableCols = prev.tableColumns.filter(
        (col) => col.customFieldId !== fieldId,
      );
      return {
        ...prev,
        customFields: nextCustom,
        tableColumns: nextTableCols,
      };
    });
  };

  // Move custom field order
  const handleMoveCustomField = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= draftSchema.customFields.length) return;

    setDraftSchema((prev) => {
      const next = [...prev.customFields];
      const temp = next[index];
      next[index] = next[targetIdx];
      next[targetIdx] = temp;
      const reordered = next.map((f, i) => ({ ...f, order: i + 1 }));
      return {
        ...prev,
        customFields: reordered,
      };
    });
  };

  // Table Column Reorder
  const handleMoveTableColumn = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= draftSchema.tableColumns.length) return;

    setDraftSchema((prev) => {
      const next = [...prev.tableColumns];
      const temp = next[index];
      next[index] = next[targetIdx];
      next[targetIdx] = temp;
      const reordered = next.map((c, i) => ({ ...c, order: i + 1 }));
      return {
        ...prev,
        tableColumns: reordered,
      };
    });
  };

  // Table Column visibility toggle
  const handleToggleColumnVisible = (columnKey: string) => {
    setDraftSchema((prev) => {
      const nextCols = prev.tableColumns.map((col) => {
        if (col.columnKey === columnKey) {
          return { ...col, visible: !col.visible };
        }
        return col;
      });
      return { ...prev, tableColumns: nextCols };
    });
  };

  // Table Column header label rename
  const handleRenameColumnHeader = (columnKey: string, newLabel: string) => {
    setDraftSchema((prev) => {
      const nextCols = prev.tableColumns.map((col) => {
        if (col.columnKey === columnKey) {
          return { ...col, label: newLabel };
        }
        return col;
      });
      return { ...prev, tableColumns: nextCols };
    });
  };

  // Apply Preset
  const handleApplyPreset = (presetId: string) => {
    setDraftSchema((prev) => applyPresetToCategorySchema(prev, presetId));
    setPresetMenuOpen(false);
    notifySuccess(
      'Template Diterapkan',
      'Kolom input dan tabel berhasil diperbarui dari template.',
    );
  };

  // Reset to default
  const handleResetToDefault = async () => {
    if (!isPrimaryAdmin) {
      notifyWarning('Akses Dibatasi', 'Hanya Admin Utama yang dapat mereset konfigurasi kategori.');
      return;
    }
    setResetting(true);
    try {
      if (onResetSchema) {
        await onResetSchema(selectedCatId, currentCategoryRecord);
      }
      const def = createDefaultCategorySchema(
        selectedCatId,
        currentCategoryRecord?.namaKategori || selectedCatId,
        currentCategoryRecord?.kodeKategori || 'BRG',
      );
      setDraftSchema(def);
      notifySuccess(
        'Format Dipulihkan',
        `Pengaturan kolom & tabel kategori "${currentCategoryRecord?.namaKategori || selectedCatId}" kembali ke bawaan.`,
        { sound: 'delete' },
      );
    } catch (err) {
      notifyError(
        'Gagal Mereset',
        err instanceof Error ? err.message : 'Gagal mereset skema kategori.',
      );
    } finally {
      setResetting(false);
    }
  };

  // Save changes
  const handleSave = async () => {
    if (!isPrimaryAdmin) {
      notifyWarning('Akses Dibatasi', 'Hanya Admin Utama yang berwenang menyimpan konfigurasi kolom & form input.');
      return;
    }

    setSaving(true);
    try {
      await onSaveSchema(selectedCatId, {
        ...draftSchema,
        categoryId: selectedCatId,
        categoryName: currentCategoryRecord?.namaKategori || selectedCatId,
      });
      notifySuccess(
        'Pengaturan Tersimpan!',
        `Kolom tabel dan jenis penginputan untuk "${currentCategoryRecord?.namaKategori || selectedCatId}" berhasil disimpan dan langsung aktif di seluruh sistem.`,
        { sound: 'create' },
      );
      onClose();
    } catch (err) {
      notifyError(
        'Gagal Menyimpan',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan konfigurasi kategori.',
      );
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="category-schema-editor-title"
      onClick={() => {
        if (!saving && !resetting) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[96dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex flex-col gap-3 border-b border-slate-200/90 bg-slate-50/80 px-4 py-3 sm:px-6 sm:py-4 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${visualColor.surfaceClass}`}
              >
                <VisualIcon className="h-5 w-5" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="category-schema-editor-title"
                    className="font-display text-base font-bold text-slate-900 dark:text-white"
                  >
                    Pengaturan Kolom Tabel &amp; Input Kategori
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-md bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-800 dark:bg-blue-950/80 dark:text-sky-300">
                    <ShieldCheck className="h-3 w-3" />
                    <span>Admin Utama</span>
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Atur sendiri susunan kolom tabel, kolom wajib/opsional, dan tambahkan input kustom (teks, angka, dropdown, tanggal, checkbox, dsb) untuk kategori ini.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={saving || resetting}
              onClick={onClose}
              className="rounded-xl p-2 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 disabled:opacity-50 cursor-pointer dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Tutup modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Category Switcher Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <div className="flex items-center gap-2">
              <label
                htmlFor="category-select-dropdown"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Pilih Kategori:
              </label>
              <div className="relative">
                <select
                  id="category-select-dropdown"
                  value={selectedCatId}
                  onChange={(e) => setSelectedCatId(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white py-1.5 pl-3 pr-8 text-xs font-semibold text-slate-800 shadow-2xs focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.slug || cat.id}>
                      {cat.namaKategori} ({cat.kodeKategori})
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              </div>

              <span className="rounded-lg bg-slate-200/70 px-2 py-1 font-mono text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Awalan QR: {currentCategoryRecord?.kodeKategori || 'KAT'}
              </span>
            </div>

            {/* Presets & Reset */}
            <div className="flex items-center gap-2">
              {/* Preset Menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPresetMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  <span>Template Cepat</span>
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </button>

                {presetMenuOpen && (
                  <div className="absolute right-0 top-full z-20 mt-1.5 w-80 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-800 dark:bg-slate-900">
                    <p className="px-2.5 py-1 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      Terapkan Template Kolom:
                    </p>
                    <div className="mt-1 space-y-1">
                      {CATEGORY_SCHEMA_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleApplyPreset(p.id)}
                          className="w-full rounded-xl p-2.5 text-left transition-colors hover:bg-blue-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-semibold text-slate-900 dark:text-white">
                              {p.name}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {p.badge}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                            {p.description}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Reset to Default */}
              <button
                type="button"
                disabled={resetting || saving}
                onClick={handleResetToDefault}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                title="Pulihkan seluruh kolom ke pengaturan bawaan sistem"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Bawaan</span>
              </button>
            </div>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-slate-200 bg-white px-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'inputs'}
              onClick={() => setActiveTab('inputs')}
              className={`inline-flex items-center gap-2 border-b-2 px-3 py-3 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'inputs'
                  ? 'border-blue-600 text-blue-700 dark:border-sky-400 dark:text-sky-300'
                  : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Sliders className="h-4 w-4" />
              <span>01. Jenis Penginputan (Form Input)</span>
              <span className="rounded-full bg-blue-100 px-1.5 py-0.2 font-mono text-[10px] text-blue-700 dark:bg-blue-950 dark:text-sky-300">
                {draftSchema.customFields.length} kustom
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'table'}
              onClick={() => setActiveTab('table')}
              className={`inline-flex items-center gap-2 border-b-2 px-3 py-3 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'table'
                  ? 'border-blue-600 text-blue-700 dark:border-sky-400 dark:text-sky-300'
                  : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Table2 className="h-4 w-4" />
              <span>02. Isi Kolom Tabel (Data Barang)</span>
              <span className="rounded-full bg-slate-100 px-1.5 py-0.2 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {draftSchema.tableColumns.filter((c) => c.visible).length} aktif
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'preview'}
              onClick={() => setActiveTab('preview')}
              className={`inline-flex items-center gap-2 border-b-2 px-3 py-3 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'preview'
                  ? 'border-blue-600 text-blue-700 dark:border-sky-400 dark:text-sky-300'
                  : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Eye className="h-4 w-4" />
              <span>03. Pratinjau Langsung (Live Preview)</span>
            </button>
          </div>
        </div>

        {/* Tab Contents (Scrollable) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* TAB 1: FORM INPUT CONFIGURATION */}
          {activeTab === 'inputs' && (
            <div className="space-y-6">
              {/* Bagian 1: Kolom Input Standar */}
              <section className="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-950/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      A. Kolom Penginputan Standar
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Tentukan kolom dasar mana saja yang aktif atau wajib diisi saat operator menginput barang kategori ini.
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {/* Kode Barang */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Kode Barang
                      </span>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftSchema.standardFields.kodeBarang.enabled}
                          onChange={(e) =>
                            updateStandardField('kodeBarang', {
                              enabled: e.target.checked,
                            })
                          }
                          className="sr-only peer"
                        />
                        <div className="w-8 h-4 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 dark:bg-slate-700"></div>
                      </label>
                    </div>
                    {draftSchema.standardFields.kodeBarang.enabled && (
                      <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                          <input
                            type="checkbox"
                            checked={draftSchema.standardFields.kodeBarang.required}
                            onChange={(e) =>
                              updateStandardField('kodeBarang', {
                                required: e.target.checked,
                              })
                            }
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span>Wajib Diisi</span>
                        </label>
                        <input
                          type="text"
                          value={draftSchema.standardFields.kodeBarang.label || ''}
                          onChange={(e) =>
                            updateStandardField('kodeBarang', {
                              label: e.target.value,
                            })
                          }
                          placeholder="Label (Kode Barang)"
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                      </div>
                    )}
                  </div>

                  {/* Serial Number (SN) */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Nomor Seri (SN)
                      </span>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftSchema.standardFields.serialNumber.enabled}
                          onChange={(e) =>
                            updateStandardField('serialNumber', {
                              enabled: e.target.checked,
                            })
                          }
                          className="sr-only peer"
                        />
                        <div className="w-8 h-4 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 dark:bg-slate-700"></div>
                      </label>
                    </div>
                    {draftSchema.standardFields.serialNumber.enabled && (
                      <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                          <input
                            type="checkbox"
                            checked={draftSchema.standardFields.serialNumber.required}
                            onChange={(e) =>
                              updateStandardField('serialNumber', {
                                required: e.target.checked,
                              })
                            }
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span>Wajib Diisi</span>
                        </label>
                        <input
                          type="text"
                          value={draftSchema.standardFields.serialNumber.label || ''}
                          onChange={(e) =>
                            updateStandardField('serialNumber', {
                              label: e.target.value,
                            })
                          }
                          placeholder="Label (SN Barang)"
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                      </div>
                    )}
                  </div>

                  {/* Pengguna / Penanggung Jawab */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Pengguna / PIC
                      </span>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftSchema.standardFields.pengguna.enabled}
                          onChange={(e) =>
                            updateStandardField('pengguna', {
                              enabled: e.target.checked,
                            })
                          }
                          className="sr-only peer"
                        />
                        <div className="w-8 h-4 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 dark:bg-slate-700"></div>
                      </label>
                    </div>
                    {draftSchema.standardFields.pengguna.enabled && (
                      <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                          <input
                            type="checkbox"
                            checked={draftSchema.standardFields.pengguna.required}
                            onChange={(e) =>
                              updateStandardField('pengguna', {
                                required: e.target.checked,
                              })
                            }
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span>Wajib Diisi</span>
                        </label>
                        <input
                          type="text"
                          value={draftSchema.standardFields.pengguna.label || ''}
                          onChange={(e) =>
                            updateStandardField('pengguna', {
                              label: e.target.value,
                            })
                          }
                          placeholder="Label (Pengguna / Tim / Pos)"
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                      </div>
                    )}
                  </div>

                  {/* Lokasi Aset */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Lokasi Barang
                      </span>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftSchema.standardFields.lokasi.enabled}
                          onChange={(e) =>
                            updateStandardField('lokasi', {
                              enabled: e.target.checked,
                            })
                          }
                          className="sr-only peer"
                        />
                        <div className="w-8 h-4 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 dark:bg-slate-700"></div>
                      </label>
                    </div>
                    {draftSchema.standardFields.lokasi.enabled && (
                      <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                          <input
                            type="checkbox"
                            checked={draftSchema.standardFields.lokasi.required}
                            onChange={(e) =>
                              updateStandardField('lokasi', {
                                required: e.target.checked,
                              })
                            }
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span>Wajib Diisi</span>
                        </label>
                        <input
                          type="text"
                          value={draftSchema.standardFields.lokasi.label || ''}
                          onChange={(e) =>
                            updateStandardField('lokasi', {
                              label: e.target.value,
                            })
                          }
                          placeholder="Label (Lokasi Barang)"
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                      </div>
                    )}
                  </div>

                  {/* IP Address */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        IP Address
                      </span>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftSchema.standardFields.ipAddress.enabled}
                          onChange={(e) =>
                            updateStandardField('ipAddress', {
                              enabled: e.target.checked,
                            })
                          }
                          className="sr-only peer"
                        />
                        <div className="w-8 h-4 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 dark:bg-slate-700"></div>
                      </label>
                    </div>
                    {draftSchema.standardFields.ipAddress.enabled && (
                      <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                          <input
                            type="checkbox"
                            checked={draftSchema.standardFields.ipAddress.required}
                            onChange={(e) =>
                              updateStandardField('ipAddress', {
                                required: e.target.checked,
                              })
                            }
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span>Wajib Diisi</span>
                        </label>
                      </div>
                    )}
                  </div>

                  {/* No SIM Card */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        No. SIM Card
                      </span>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftSchema.standardFields.noSimCard.enabled}
                          onChange={(e) =>
                            updateStandardField('noSimCard', {
                              enabled: e.target.checked,
                            })
                          }
                          className="sr-only peer"
                        />
                        <div className="w-8 h-4 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 dark:bg-slate-700"></div>
                      </label>
                    </div>
                    {draftSchema.standardFields.noSimCard.enabled && (
                      <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                          <input
                            type="checkbox"
                            checked={draftSchema.standardFields.noSimCard.required}
                            onChange={(e) =>
                              updateStandardField('noSimCard', {
                                required: e.target.checked,
                              })
                            }
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span>Wajib Diisi</span>
                        </label>
                      </div>
                    )}
                  </div>

                  {/* ID Radio */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        ID Radio
                      </span>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftSchema.standardFields.idRadio.enabled}
                          onChange={(e) =>
                            updateStandardField('idRadio', {
                              enabled: e.target.checked,
                            })
                          }
                          className="sr-only peer"
                        />
                        <div className="w-8 h-4 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 dark:bg-slate-700"></div>
                      </label>
                    </div>
                    {draftSchema.standardFields.idRadio.enabled && (
                      <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                          <input
                            type="checkbox"
                            checked={draftSchema.standardFields.idRadio.required}
                            onChange={(e) =>
                              updateStandardField('idRadio', {
                                required: e.target.checked,
                              })
                            }
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span>Wajib Diisi</span>
                        </label>
                      </div>
                    )}
                  </div>

                  {/* Jumlah & Min Stok */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Jumlah &amp; Min. Stok
                      </span>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftSchema.standardFields.jumlahStok.enabled}
                          onChange={(e) =>
                            updateStandardField('jumlahStok', {
                              enabled: e.target.checked,
                            })
                          }
                          className="sr-only peer"
                        />
                        <div className="w-8 h-4 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 dark:bg-slate-700"></div>
                      </label>
                    </div>
                  </div>

                  {/* Foto / Kamera */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Foto / Kamera
                      </span>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftSchema.standardFields.gambar.enabled}
                          onChange={(e) =>
                            updateStandardField('gambar', {
                              enabled: e.target.checked,
                            })
                          }
                          className="sr-only peer"
                        />
                        <div className="w-8 h-4 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 dark:bg-slate-700"></div>
                      </label>
                    </div>
                  </div>
                </div>
              </section>

              {/* Bagian 2: Kolom Input Kustom Baru */}
              <section className="rounded-2xl border border-blue-200/80 bg-blue-50/20 p-4 sm:p-5 dark:border-blue-900/50 dark:bg-sky-950/20">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>B. Kolom Penginputan Kustom (Dynamic Fields)</span>
                      <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-700 dark:bg-blue-900/60 dark:text-sky-300">
                        {draftSchema.customFields.length} Dibuat
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Tambahkan kolom spesifik untuk kategori ini (misal: Alamat MAC, Tanggal Garansi, Daya Watt, Nilai Aset Rp, Pilihan Dropdown Opsi, dll).
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddCustomField}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Tambah Kolom Input Baru</span>
                  </button>
                </div>

                {/* Empty State */}
                {draftSchema.customFields.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700">
                    <Sliders className="mx-auto h-8 w-8 text-slate-400" />
                    <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Belum ada kolom kustom untuk kategori ini
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                      Klik tombol &ldquo;Tambah Kolom Input Baru&rdquo; di atas atau pilih salah satu &ldquo;Template Cepat&rdquo; untuk langsung memuat contoh kolom.
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {draftSchema.customFields.map((field, idx) => (
                      <div
                        key={field.id}
                        className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
                          <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-50 font-mono text-xs font-bold text-blue-700 dark:bg-blue-950/60 dark:text-sky-300">
                              #{idx + 1}
                            </span>
                            <span className="font-mono text-[10px] text-slate-400">
                              ID: {field.id}
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveCustomField(idx, -1)}
                              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 cursor-pointer dark:hover:bg-slate-800"
                              title="Geser ke atas"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === draftSchema.customFields.length - 1}
                              onClick={() => handleMoveCustomField(idx, 1)}
                              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 cursor-pointer dark:hover:bg-slate-800"
                              title="Geser ke bawah"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomField(field.id)}
                              className="rounded p-1 text-red-500 hover:bg-red-50 hover:text-red-700 cursor-pointer dark:hover:bg-red-950/50"
                              title="Hapus kolom ini"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Field Config Grid */}
                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          {/* Label Input */}
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              Nama / Label Kolom:
                            </label>
                            <input
                              type="text"
                              value={field.label}
                              onChange={(e) =>
                                handleUpdateCustomField(field.id, {
                                  label: e.target.value,
                                })
                              }
                              placeholder="Contoh: Daya Listrik, Alamat MAC"
                              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                          </div>

                          {/* Tipe Penginputan */}
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              Jenis Penginputan (Tipe Data):
                            </label>
                            <select
                              value={field.type}
                              onChange={(e) =>
                                handleUpdateCustomField(field.id, {
                                  type: e.target.value as CategoryCustomFieldType,
                                })
                              }
                              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            >
                              {CATEGORY_FIELD_TYPES.map((t) => (
                                <option key={t.type} value={t.type}>
                                  {t.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          {/* Placeholder / Unit */}
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              {field.type === 'number'
                                ? 'Satuan / Unit (misal: Watt, Kg, Port):'
                                : 'Petunjuk Placeholder:'}
                            </label>
                            {field.type === 'number' ? (
                              <input
                                type="text"
                                value={field.unit || ''}
                                onChange={(e) =>
                                  handleUpdateCustomField(field.id, {
                                    unit: e.target.value,
                                  })
                                }
                                placeholder="Watt, Mbps, V, Port"
                                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                              />
                            ) : (
                              <input
                                type="text"
                                value={field.placeholder || ''}
                                onChange={(e) =>
                                  handleUpdateCustomField(field.id, {
                                    placeholder: e.target.value,
                                  })
                                }
                                placeholder="Contoh teks petunjuk"
                                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                              />
                            )}
                          </div>

                          {/* Options if select / multiselect / badge_select */}
                          {(field.type === 'select' ||
                            field.type === 'multiselect' ||
                            field.type === 'badge_select') && (
                            <div className="sm:col-span-2 lg:col-span-1">
                              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                Pilihan Opsi (pisahkan koma):
                              </label>
                              <input
                                type="text"
                                value={(field.options || []).join(', ')}
                                onChange={(e) =>
                                  handleUpdateCustomField(field.id, {
                                    options: e.target.value
                                      .split(',')
                                      .map((s) => s.trim())
                                      .filter(Boolean),
                                  })
                                }
                                placeholder="VHF, UHF, Dual Band"
                                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                              />
                            </div>
                          )}

                          {/* Checkbox Options (Wajib, Tabel, Cari, Ekspor) */}
                          <div className="flex flex-wrap items-center gap-3 pt-2 sm:col-span-2 lg:col-span-4 border-t border-slate-50 dark:border-slate-800/60">
                            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={field.required}
                                onChange={(e) =>
                                  handleUpdateCustomField(field.id, {
                                    required: e.target.checked,
                                  })
                                }
                                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                              />
                              <span>Wajib Diisi</span>
                            </label>

                            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={field.showInTable}
                                onChange={(e) =>
                                  handleUpdateCustomField(field.id, {
                                    showInTable: e.target.checked,
                                  })
                                }
                                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                              />
                              <span>Tampilkan di Tabel</span>
                            </label>

                            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={field.showInFilter}
                                onChange={(e) =>
                                  handleUpdateCustomField(field.id, {
                                    showInFilter: e.target.checked,
                                  })
                                }
                                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                              />
                              <span>Bisa Dicari di Pencarian</span>
                            </label>

                            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={field.showInExport}
                                onChange={(e) =>
                                  handleUpdateCustomField(field.id, {
                                    showInExport: e.target.checked,
                                  })
                                }
                                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                              />
                              <span>Ikut Diekspor (PDF/Excel)</span>
                            </label>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 2: TABLE COLUMNS CONFIGURATION */}
          {activeTab === 'table' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Pengaturan Kolom Tabel (Data Barang)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Atur kolom apa saja yang tampil saat pengguna membuka atau menyaring tabel kategori &ldquo;{currentCategoryRecord?.namaKategori}&rdquo;. Anda juga bisa mengubah urutan dan judul header kolom.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const nextCols = createDefaultTableColumns(
                      selectedCatId,
                      draftSchema.customFields,
                    );
                    setDraftSchema((prev) => ({
                      ...prev,
                      tableColumns: nextCols,
                    }));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Susunan Kolom</span>
                </button>
              </div>

              {/* Table Columns List */}
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                {draftSchema.tableColumns.map((col, idx) => (
                  <div
                    key={col.columnKey}
                    className={`flex flex-wrap items-center justify-between gap-3 p-3 transition-colors ${
                      col.visible
                        ? 'bg-white dark:bg-slate-900'
                        : 'bg-slate-50/70 opacity-60 dark:bg-slate-950/40'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {/* Drag / Move Up & Down */}
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveTableColumn(idx, -1)}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 cursor-pointer dark:hover:bg-slate-800"
                          title="Naikkan urutan kolom"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === draftSchema.tableColumns.length - 1}
                          onClick={() => handleMoveTableColumn(idx, 1)}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 cursor-pointer dark:hover:bg-slate-800"
                          title="Turunkan urutan kolom"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <span className="w-5 font-mono text-xs font-bold text-slate-400 tabular-nums shrink-0">
                        #{idx + 1}
                      </span>

                      {/* Visibility Toggle Button */}
                      <button
                        type="button"
                        onClick={() => handleToggleColumnVisible(col.columnKey)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer shrink-0 transition-colors ${
                          col.visible
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {col.visible ? (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            <span>Tampil</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3.5 w-3.5" />
                            <span>Sembunyi</span>
                          </>
                        )}
                      </button>

                      {/* Header Label Input */}
                      <div className="min-w-0 flex-1">
                        <input
                          type="text"
                          value={col.label}
                          onChange={(e) =>
                            handleRenameColumnHeader(col.columnKey, e.target.value)
                          }
                          className="w-full max-w-sm rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                      </div>
                    </div>

                    {/* Column Metadata Badge */}
                    <div className="flex items-center gap-2 shrink-0">
                      {col.isCustomField ? (
                        <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-sky-300">
                          Kolom Kustom
                        </span>
                      ) : (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                          Kolom Standar
                        </span>
                      )}

                      <select
                        value={col.align}
                        onChange={(e) => {
                          const align = e.target.value as 'left' | 'center' | 'right';
                          setDraftSchema((prev) => ({
                            ...prev,
                            tableColumns: prev.tableColumns.map((c) =>
                              c.columnKey === col.columnKey ? { ...c, align } : c,
                            ),
                          }));
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        title="Perataan Teks Kolom"
                      >
                        <option value="left">Rata Kiri</option>
                        <option value="center">Rata Tengah</option>
                        <option value="right">Rata Kanan</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: LIVE PREVIEW */}
          {activeTab === 'preview' && (
            <div className="space-y-6">
              {/* Live Form Preview */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                  <h4 className="font-display text-xs font-bold text-slate-900 uppercase tracking-wider dark:text-white flex items-center gap-2">
                    <Sliders className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                    <span>Pratinjau Formulir Input ({currentCategoryRecord?.namaKategori})</span>
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    Tampilan saat form dibuka oleh operator
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {/* Standard fields preview */}
                  {draftSchema.standardFields.kodeBarang.enabled && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {draftSchema.standardFields.kodeBarang.label || 'Kode Barang'}
                        {draftSchema.standardFields.kodeBarang.required && (
                          <span className="text-red-500 ml-1">*</span>
                        )}
                      </label>
                      <input
                        type="text"
                        disabled
                        value={`${currentCategoryRecord?.kodeKategori || 'BRG'}001 (Otomatis)`}
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-100/80 px-3 py-2 text-xs font-mono text-slate-600 dark:border-slate-800 dark:bg-slate-800"
                      />
                    </div>
                  )}

                  {draftSchema.standardFields.serialNumber.enabled && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {draftSchema.standardFields.serialNumber.label || 'SN Barang'}
                        {draftSchema.standardFields.serialNumber.required && (
                          <span className="text-red-500 ml-1">*</span>
                        )}
                      </label>
                      <input
                        type="text"
                        disabled
                        placeholder={draftSchema.standardFields.serialNumber.placeholder || 'Contoh: SN-12345'}
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800"
                      />
                    </div>
                  )}

                  {draftSchema.standardFields.pengguna.enabled && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {draftSchema.standardFields.pengguna.label || 'Pengguna'}
                        {draftSchema.standardFields.pengguna.required && (
                          <span className="text-red-500 ml-1">*</span>
                        )}
                      </label>
                      <input
                        type="text"
                        disabled
                        placeholder={draftSchema.standardFields.pengguna.placeholder || 'Nama pengguna/pos'}
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800"
                      />
                    </div>
                  )}

                  {draftSchema.standardFields.lokasi.enabled && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {draftSchema.standardFields.lokasi.label || 'Lokasi Barang'}
                        {draftSchema.standardFields.lokasi.required && (
                          <span className="text-red-500 ml-1">*</span>
                        )}
                      </label>
                      <input
                        type="text"
                        disabled
                        placeholder={draftSchema.standardFields.lokasi.placeholder || 'Ruang / Gudang'}
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800"
                      />
                    </div>
                  )}

                  {draftSchema.standardFields.ipAddress.enabled && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        IP Address
                        {draftSchema.standardFields.ipAddress.required && (
                          <span className="text-red-500 ml-1">*</span>
                        )}
                      </label>
                      <input
                        type="text"
                        disabled
                        placeholder="192.168.1.100"
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800"
                      />
                    </div>
                  )}

                  {draftSchema.standardFields.noSimCard.enabled && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Nomor SIM Card
                        {draftSchema.standardFields.noSimCard.required && (
                          <span className="text-red-500 ml-1">*</span>
                        )}
                      </label>
                      <input
                        type="text"
                        disabled
                        placeholder="0812xxxxxxxx"
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800"
                      />
                    </div>
                  )}

                  {draftSchema.standardFields.idRadio.enabled && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        ID Radio
                        {draftSchema.standardFields.idRadio.required && (
                          <span className="text-red-500 ml-1">*</span>
                        )}
                      </label>
                      <input
                        type="text"
                        disabled
                        placeholder="ID-001"
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800"
                      />
                    </div>
                  )}

                  {/* Dynamic custom fields preview */}
                  {draftSchema.customFields.map((field) => (
                    <div key={field.id}>
                      <label className="block text-xs font-semibold text-blue-900 dark:text-sky-300">
                        {field.label}
                        {field.required && (
                          <span className="text-red-500 ml-1">*</span>
                        )}
                        <span className="ml-1.5 text-[10px] text-slate-400 font-normal">
                          ({field.type})
                        </span>
                      </label>

                      {field.type === 'boolean' ? (
                        <div className="mt-2 flex items-center gap-2">
                          <input
                            type="checkbox"
                            disabled
                            defaultChecked={Boolean(field.defaultValue)}
                            className="rounded border-slate-300 text-blue-600"
                          />
                          <span className="text-xs text-slate-600 dark:text-slate-400">
                            {field.placeholder || 'Ya / Aktif'}
                          </span>
                        </div>
                      ) : field.type === 'select' || field.type === 'badge_select' ? (
                        <select
                          disabled
                          className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800"
                        >
                          {(field.options && field.options.length > 0
                            ? field.options
                            : ['Pilihan A', 'Pilihan B']
                          ).map((opt) => (
                            <option key={opt}>{opt}</option>
                          ))}
                        </select>
                      ) : field.type === 'textarea' ? (
                        <textarea
                          disabled
                          rows={2}
                          placeholder={field.placeholder || 'Catatan detail...'}
                          className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800"
                        />
                      ) : (
                        <div className="relative mt-1">
                          <input
                            type={field.type === 'number' ? 'number' : 'text'}
                            disabled
                            placeholder={field.placeholder || `Input ${field.label}...`}
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800"
                          />
                          {field.unit && (
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 uppercase">
                              {field.unit}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {/* Live Table Preview */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                  <h4 className="font-display text-xs font-bold text-slate-900 uppercase tracking-wider dark:text-white flex items-center gap-2">
                    <Table2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Pratinjau Tampilan Tabel ({draftSchema.tableColumns.filter((c) => c.visible).length} Kolom Aktif)</span>
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    Sesuai pengaturan kolom yang Anda aktifkan di Tab 2
                  </span>
                </div>

                <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {draftSchema.tableColumns
                          .filter((c) => c.visible)
                          .map((col) => (
                            <th
                              key={col.columnKey}
                              className={`px-3 py-2.5 whitespace-nowrap border-b border-slate-200 dark:border-slate-700 ${ALIGN_TEXT_CLASS[col.align ?? 'left']}`}
                            >
                              <span>{col.label}</span>
                              {col.isCustomField && (
                                <span className="ml-1 text-[9px] font-bold text-blue-500 uppercase">
                                  *
                                </span>
                              )}
                            </th>
                          ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      <tr>
                        {draftSchema.tableColumns
                          .filter((c) => c.visible)
                          .map((col) => {
                            if (col.columnKey === 'foto') {
                              return (
                                <td key={col.columnKey} className="px-3 py-2 text-center">
                                  <div className="mx-auto h-7 w-7 rounded-lg bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-[10px] text-slate-500">
                                    IMG
                                  </div>
                                </td>
                              );
                            }
                            if (col.columnKey === 'statusBarang') {
                              return (
                                <td key={col.columnKey} className="px-3 py-2">
                                  <span className="inline-flex rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                                    Tersedia
                                  </span>
                                </td>
                              );
                            }
                            if (col.columnKey === 'aksi') {
                              return (
                                <td key={col.columnKey} className="px-3 py-2 text-right">
                                  <span className="text-[11px] text-blue-600 dark:text-sky-400">
                                    [Detail / Edit]
                                  </span>
                                </td>
                              );
                            }
                            if (col.isCustomField) {
                              const cf = draftSchema.customFields.find(
                                (f) => f.id === col.customFieldId,
                              );
                              return (
                                <td
                                  key={col.columnKey}
                                  className={`px-3 py-2 font-mono text-xs text-blue-700 dark:text-sky-300 ${ALIGN_TEXT_CLASS[col.align ?? 'left']}`}
                                >
                                  {cf?.type === 'currency'
                                    ? 'Rp 1.500.000'
                                    : cf?.type === 'number'
                                    ? `24 ${cf.unit || ''}`
                                    : cf?.type === 'badge_select'
                                    ? 'Normal'
                                    : cf?.type === 'boolean'
                                    ? 'Ya'
                                    : 'Data Contoh'}
                                </td>
                              );
                            }
                            return (
                              <td
                                key={col.columnKey}
                                className={`px-3 py-2 text-slate-700 dark:text-slate-300 ${ALIGN_TEXT_CLASS[col.align ?? 'left']}`}
                              >
                                {col.columnKey === 'kodeBarang'
                                  ? `${currentCategoryRecord?.kodeKategori || 'BRG'}001`
                                  : col.columnKey === 'snBarang'
                                  ? 'SN-849201'
                                  : col.columnKey === 'qrcode'
                                  ? 'QR-INV-001'
                                  : col.columnKey === 'tanggal'
                                  ? '2026-11-29'
                                  : 'Contoh'}
                              </td>
                            );
                          })}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/90 bg-slate-50/80 px-4 py-3 sm:px-6 sm:py-4 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center gap-2">
            {!isPrimaryAdmin ? (
              <div className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>Mode Lihat: Hanya Admin Utama yang berwenang mengubah format tabel &amp; input.</span>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Perubahan akan langsung aktif untuk semua pengguna saat disimpan.
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving || resetting}
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Batal
            </button>

            {isPrimaryAdmin && (
              <button
                type="button"
                disabled={saving || resetting}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-4 w-4" />
                <span>{saving ? 'Menyimpan...' : 'Simpan Konfigurasi'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
