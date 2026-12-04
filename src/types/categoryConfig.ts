export type CategoryCustomFieldType =
  | 'text'
  | 'number'
  | 'select'
  | 'multiselect'
  | 'date'
  | 'textarea'
  | 'boolean'
  | 'currency'
  | 'url'
  | 'badge_select';

export interface CategoryCustomFieldTypeOption {
  type: CategoryCustomFieldType;
  label: string;
  description: string;
  iconName: string;
}

export const CATEGORY_FIELD_TYPES: CategoryCustomFieldTypeOption[] = [
  {
    type: 'text',
    label: 'Teks Singkat',
    description: 'Input satu baris (contoh: Merk, Nomor Rak, Versi Firmware, Vendor)',
    iconName: 'Type',
  },
  {
    type: 'number',
    label: 'Angka & Satuan',
    description: 'Nilai numerik dengan satuan (contoh: Watt, Voltase, Port, Resolusi)',
    iconName: 'Hash',
  },
  {
    type: 'select',
    label: 'Pilihan Dropdown',
    description: 'Pilihan tunggal dari daftar opsi yang ditentukan Admin Utama',
    iconName: 'ListFilter',
  },
  {
    type: 'multiselect',
    label: 'Pilihan Ganda (Multi-Tag)',
    description: 'Dapat memilih satu atau lebih opsi/fitur sekaligus (contoh: Kelengkapan)',
    iconName: 'Tags',
  },
  {
    type: 'date',
    label: 'Tanggal Kalender',
    description: 'Pencatatan tanggal penting (contoh: Tanggal Kalibrasi, Akhir Garansi)',
    iconName: 'Calendar',
  },
  {
    type: 'textarea',
    label: 'Catatan Panjang (Textarea)',
    description: 'Teks beberapa baris untuk deskripsi teknis, SOP, atau catatan khusus',
    iconName: 'AlignLeft',
  },
  {
    type: 'boolean',
    label: 'Sakelar Ya / Tidak',
    description: 'Kotak centang / switch aktif (contoh: Tahan Air, Unit Sewa, Terpasang Antena)',
    iconName: 'ToggleRight',
  },
  {
    type: 'currency',
    label: 'Nilai Rupiah (Harga / Nilai)',
    description: 'Format mata uang otomatis (contoh: Nilai Aset Rp, Biaya Pengadaan)',
    iconName: 'Coins',
  },
  {
    type: 'url',
    label: 'Tautan Web / Dokumen URL',
    description: 'Link ke datasheet, manual book PDF, atau dokumen pemeliharaan',
    iconName: 'Link',
  },
  {
    type: 'badge_select',
    label: 'Status / Tingkat Berwarna',
    description: 'Pilihan berlabel badge warna-warni (contoh: Prioritas Kritis, Tinggi, Normal)',
    iconName: 'Sparkles',
  },
];

export interface CategoryCustomFieldDefinition {
  id: string;
  label: string;
  type: CategoryCustomFieldType;
  placeholder?: string;
  hint?: string;
  required: boolean;
  options?: string[];
  defaultValue?: any;
  unit?: string;
  showInTable: boolean;
  showInFilter: boolean;
  showInExport: boolean;
  tableColumnLabel?: string;
  tableColumnWidth?: 'auto' | 'sm' | 'md' | 'lg';
  order: number;
}

export interface CategoryStandardFieldOption {
  enabled: boolean;
  required: boolean;
  label?: string;
  placeholder?: string;
}

export interface CategoryStandardFieldsConfig {
  kodeBarang: CategoryStandardFieldOption & {
    autoGenerate: boolean;
    prefixOverride?: string;
  };
  serialNumber: CategoryStandardFieldOption;
  modelBarang: CategoryStandardFieldOption;
  pengguna: CategoryStandardFieldOption;
  lokasi: CategoryStandardFieldOption;
  ipAddress: CategoryStandardFieldOption;
  noSimCard: CategoryStandardFieldOption;
  idRadio: CategoryStandardFieldOption;
  jumlahStok: CategoryStandardFieldOption;
  gambar: CategoryStandardFieldOption & { allowCamera?: boolean };
  keterangan: CategoryStandardFieldOption;
}

export interface CategoryTableColumnConfig {
  columnKey: string;
  label: string;
  visible: boolean;
  order: number;
  align: 'left' | 'center' | 'right';
  isCustomField: boolean;
  customFieldId?: string;
}

export interface CategorySchemaConfig {
  categoryId: string;
  categoryName: string;
  standardFields: CategoryStandardFieldsConfig;
  customFields: CategoryCustomFieldDefinition[];
  tableColumns: CategoryTableColumnConfig[];
  updatedBy?: string;
  updatedByEmail?: string;
  updatedAt?: string;
}

export interface CategorySchemasStore {
  schemas: Record<string, CategorySchemaConfig>;
  updatedBy?: string;
  updatedByEmail?: string;
  updatedAt?: any;
}
