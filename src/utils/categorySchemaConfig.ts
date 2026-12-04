import type {
  CategoryCustomFieldDefinition,
  CategorySchemaConfig,
  CategoryStandardFieldsConfig,
  CategoryTableColumnConfig,
  InventoryCategoryRecord,
} from '../types/inventory';
export type { CategorySchemaConfig } from '../types/inventory';
export { CATEGORY_FIELD_TYPES, type CategoryCustomFieldTypeOption } from '../types/categoryConfig';

export const CATEGORY_SCHEMAS_DOC_ID = 'category_schemas';
const LOCAL_STORAGE_KEY = 'app_category_schemas_cache_v1';

export const DEFAULT_STANDARD_TABLE_COLUMNS: Array<{
  columnKey: string;
  label: string;
  align: 'left' | 'center' | 'right';
  defaultVisible: boolean;
}> = [
  { columnKey: 'foto', label: 'Foto', align: 'center', defaultVisible: true },
  { columnKey: 'kodeBarang', label: 'Kode Barang', align: 'left', defaultVisible: true },
  { columnKey: 'namaBarang', label: 'Nama Kategori / Barang', align: 'left', defaultVisible: false },
  { columnKey: 'modelBarang', label: 'Model Barang', align: 'left', defaultVisible: true },
  { columnKey: 'snBarang', label: 'SN Barang', align: 'left', defaultVisible: true },
  { columnKey: 'ipAddress', label: 'IP Address', align: 'left', defaultVisible: false },
  { columnKey: 'noSimCard', label: 'Nomor SIM Card', align: 'left', defaultVisible: false },
  { columnKey: 'idRadio', label: 'ID Radio', align: 'left', defaultVisible: false },
  { columnKey: 'pengguna', label: 'Pengguna', align: 'left', defaultVisible: true },
  { columnKey: 'lokasiBarang', label: 'Lokasi Aset', align: 'left', defaultVisible: true },
  { columnKey: 'qrcode', label: 'QR Code', align: 'left', defaultVisible: true },
  { columnKey: 'tanggal', label: 'Tanggal', align: 'left', defaultVisible: true },
  { columnKey: 'statusBarang', label: 'Status Barang', align: 'left', defaultVisible: true },
  { columnKey: 'jumlahBarang', label: 'Jumlah / Stok', align: 'center', defaultVisible: false },
  { columnKey: 'keterangan', label: 'Keterangan', align: 'left', defaultVisible: false },
  { columnKey: 'aksi', label: 'Aksi', align: 'right', defaultVisible: true },
];

export function createDefaultStandardFields(
  categoryId: string,
  qrPrefix: string = 'BRG',
): CategoryStandardFieldsConfig {
  const idLower = categoryId.toLowerCase();
  const isRadio = idLower === 'ht' || idLower === 'rig';
  const isTerminal = idLower === 'hht' || idLower === 'pager' || idLower === 'vmt';

  return {
    kodeBarang: {
      enabled: isTerminal || idLower.includes('terminal'),
      required: isTerminal,
      autoGenerate: true,
      prefixOverride: qrPrefix,
      label: 'Kode Barang',
    },
    serialNumber: {
      enabled: true,
      required: true,
      label: 'SN Barang (Nomor Seri)',
      placeholder: `Contoh: ${qrPrefix}-84920112`,
    },
    modelBarang: {
      enabled: true,
      required: true,
      label: 'Model / Tipe Perangkat',
      placeholder: 'Pilih saran atau ketik model baru',
    },
    pengguna: {
      enabled: true,
      required: false,
      label: isRadio
        ? 'Pengguna / Pos / Regu'
        : isTerminal
        ? 'Operator / Unit Kendaraan'
        : 'Pengguna / Penanggung Jawab',
      placeholder: 'Nama karyawan, pos, atau tim pemegang',
    },
    lokasi: {
      enabled: true,
      required: false,
      label: 'Lokasi Barang',
      placeholder: 'Gudang, Posko, Kendaraan, atau Lantai',
    },
    ipAddress: {
      enabled: isTerminal || idLower.includes('ip') || idLower.includes('lan'),
      required: false,
      label: 'IP Address',
      placeholder: '192.168.1.100',
    },
    noSimCard: {
      enabled: isTerminal,
      required: false,
      label: 'Nomor SIM Card',
      placeholder: '0812xxxxxxxx',
    },
    idRadio: {
      enabled: isRadio,
      required: isRadio,
      label: 'ID Radio',
      placeholder: 'ID-001 / Radio CH',
    },
    jumlahStok: {
      enabled: true,
      required: false,
      label: 'Jumlah Unit & Min. Stok',
    },
    gambar: {
      enabled: true,
      required: false,
      allowCamera: true,
      label: 'Foto Barang',
    },
    keterangan: {
      enabled: true,
      required: false,
      label: 'Keterangan Tambahan',
      placeholder: 'Catatan kondisi, kelengkapan, dll.',
    },
  };
}

export function createDefaultTableColumns(
  categoryId: string,
  customFields: CategoryCustomFieldDefinition[] = [],
): CategoryTableColumnConfig[] {
  const idLower = categoryId.toLowerCase();
  const isRadio = idLower === 'ht' || idLower === 'rig';
  const isTerminal = idLower === 'hht' || idLower === 'pager' || idLower === 'vmt';

  const cols: CategoryTableColumnConfig[] = [
    { columnKey: 'foto', label: 'Foto', visible: true, order: 1, align: 'center', isCustomField: false },
    { columnKey: 'kodeBarang', label: 'Kode Barang', visible: isTerminal, order: 2, align: 'left', isCustomField: false },
    { columnKey: 'modelBarang', label: 'Model Barang', visible: true, order: 3, align: 'left', isCustomField: false },
    { columnKey: 'snBarang', label: 'SN Barang', visible: true, order: 4, align: 'left', isCustomField: false },
    { columnKey: 'ipAddress', label: 'IP Address', visible: isTerminal, order: 5, align: 'left', isCustomField: false },
    { columnKey: 'noSimCard', label: 'No SIM Card', visible: isTerminal, order: 6, align: 'left', isCustomField: false },
    { columnKey: 'idRadio', label: 'ID Radio', visible: isRadio, order: 7, align: 'left', isCustomField: false },
    { columnKey: 'pengguna', label: 'Pengguna', visible: true, order: 8, align: 'left', isCustomField: false },
    { columnKey: 'lokasiBarang', label: 'Lokasi Aset', visible: true, order: 9, align: 'left', isCustomField: false },
    { columnKey: 'qrcode', label: 'QR Code', visible: true, order: 10, align: 'left', isCustomField: false },
    { columnKey: 'tanggal', label: 'Tanggal', visible: true, order: 11, align: 'left', isCustomField: false },
    { columnKey: 'statusBarang', label: 'Status Barang', visible: true, order: 12, align: 'left', isCustomField: false },
  ];

  let orderCursor = 20;
  for (const cf of customFields) {
    cols.push({
      columnKey: `custom_${cf.id}`,
      label: cf.tableColumnLabel || cf.label,
      visible: cf.showInTable,
      order: orderCursor++,
      align: cf.type === 'number' || cf.type === 'currency' ? 'right' : 'left',
      isCustomField: true,
      customFieldId: cf.id,
    });
  }

  cols.push({ columnKey: 'aksi', label: 'Aksi', visible: true, order: 99, align: 'right', isCustomField: false });

  return cols;
}

export function createDefaultCategorySchema(
  categoryId: string,
  categoryName: string,
  qrPrefix: string = 'BRG',
): CategorySchemaConfig {
  const customFields: CategoryCustomFieldDefinition[] = [];
  return {
    categoryId,
    categoryName,
    standardFields: createDefaultStandardFields(categoryId, qrPrefix),
    customFields,
    tableColumns: createDefaultTableColumns(categoryId, customFields),
  };
}

export interface CategorySchemaPreset {
  id: string;
  name: string;
  description: string;
  badge: string;
  customFields: Omit<CategoryCustomFieldDefinition, 'order'>[];
  standardFieldsModifier: (current: CategoryStandardFieldsConfig) => Partial<CategoryStandardFieldsConfig>;
}

export const CATEGORY_SCHEMA_PRESETS: CategorySchemaPreset[] = [
  {
    id: 'perangkat_jaringan',
    name: 'Perangkat Jaringan & Komputer (CCTV, Switch, Access Point, Router)',
    description: 'Menambahkan kolom IP Address, Alamat MAC, Jumlah Port, Versi Firmware, dan Vendor',
    badge: 'IT & Network',
    customFields: [
      {
        id: 'mac_address',
        label: 'Alamat MAC (MAC Address)',
        type: 'text',
        placeholder: 'AA:BB:CC:DD:EE:FF',
        required: false,
        showInTable: true,
        showInFilter: true,
        showInExport: true,
        tableColumnLabel: 'MAC Address',
      },
      {
        id: 'jumlah_port',
        label: 'Jumlah Port LAN / PoE',
        type: 'number',
        unit: 'Port',
        placeholder: 'Contoh: 8, 16, 24, 48',
        required: false,
        showInTable: true,
        showInFilter: false,
        showInExport: true,
        tableColumnLabel: 'Jml Port',
      },
      {
        id: 'firmware_version',
        label: 'Versi Firmware / OS',
        type: 'text',
        placeholder: 'v1.4.2-build09',
        required: false,
        showInTable: false,
        showInFilter: false,
        showInExport: true,
        tableColumnLabel: 'Firmware',
      },
      {
        id: 'garansi_berakhir',
        label: 'Tanggal Berakhir Garansi',
        type: 'date',
        required: false,
        showInTable: true,
        showInFilter: false,
        showInExport: true,
        tableColumnLabel: 'Tgl Garansi',
      },
    ],
    standardFieldsModifier: (cur) => ({
      ipAddress: { ...cur.ipAddress, enabled: true, required: true },
      kodeBarang: { ...cur.kodeBarang, enabled: true, required: false },
    }),
  },
  {
    id: 'perangkat_elektronik_umum',
    name: 'Elektronik & Laptop / PC / Monitor',
    description: 'Menambahkan Spesifikasi RAM/Storage, Tanggal Pembelian, Vendor, dan Nilai Aset Rp',
    badge: 'Hardware & IT',
    customFields: [
      {
        id: 'spesifikasi_ringkas',
        label: 'Spesifikasi Ringkas (CPU/RAM/SSD)',
        type: 'text',
        placeholder: 'Core i7 / 16GB RAM / 512GB NVMe',
        required: false,
        showInTable: true,
        showInFilter: true,
        showInExport: true,
        tableColumnLabel: 'Spesifikasi',
      },
      {
        id: 'kondisi_fisik',
        label: 'Tingkat Kondisi Fisik',
        type: 'badge_select',
        options: ['Mulus 100%', 'Normal (Pemakaian)', 'Lecet Ringan', 'Perlu Servis'],
        required: false,
        showInTable: true,
        showInFilter: true,
        showInExport: true,
        tableColumnLabel: 'Kondisi',
      },
      {
        id: 'nilai_aset',
        label: 'Nilai Aset / Harga Perolehan (Rp)',
        type: 'currency',
        placeholder: '15000000',
        required: false,
        showInTable: true,
        showInFilter: false,
        showInExport: true,
        tableColumnLabel: 'Nilai Aset',
      },
      {
        id: 'vendor_distributor',
        label: 'Nama Vendor / Toko Penyedia',
        type: 'text',
        placeholder: 'PT. Teknologi Sentosa',
        required: false,
        showInTable: false,
        showInFilter: false,
        showInExport: true,
        tableColumnLabel: 'Vendor',
      },
    ],
    standardFieldsModifier: (cur) => ({
      serialNumber: { ...cur.serialNumber, enabled: true, required: true },
      pengguna: { ...cur.pengguna, enabled: true, required: false },
      lokasi: { ...cur.lokasi, enabled: true, required: true },
    }),
  },
  {
    id: 'alat_ukur_kalibrasi',
    name: 'Alat Ukur, Sensor & Radio Khusus (Alat Lapangan / Lab)',
    description: 'Menambahkan Tanggal Kalibrasi Terakhir, Siklus Kalibrasi, Frekuensi, dan Status Sertifikasi',
    badge: 'Lab & Sensor',
    customFields: [
      {
        id: 'tgl_kalibrasi_terakhir',
        label: 'Tanggal Kalibrasi Terakhir',
        type: 'date',
        required: false,
        showInTable: true,
        showInFilter: false,
        showInExport: true,
        tableColumnLabel: 'Tgl Kalibrasi',
      },
      {
        id: 'masa_berlaku_kalibrasi',
        label: 'Masa Berlaku Kalibrasi',
        type: 'select',
        options: ['6 Bulan', '1 Tahun', '2 Tahun', 'Tanpa Kalibrasi'],
        defaultValue: '1 Tahun',
        required: false,
        showInTable: true,
        showInFilter: false,
        showInExport: true,
        tableColumnLabel: 'Siklus',
      },
      {
        id: 'akurasi_toleransi',
        label: 'Nilai Akurasi / Toleransi (±)',
        type: 'text',
        placeholder: '±0.5% FS',
        required: false,
        showInTable: false,
        showInFilter: false,
        showInExport: true,
        tableColumnLabel: 'Akurasi',
      },
      {
        id: 'sertifikasi_sah',
        label: 'Sertifikat Kalibrasi Sah',
        type: 'boolean',
        defaultValue: true,
        required: false,
        showInTable: true,
        showInFilter: false,
        showInExport: true,
        tableColumnLabel: 'Sertifikat',
      },
    ],
    standardFieldsModifier: (cur) => ({
      serialNumber: { ...cur.serialNumber, enabled: true, required: true },
      lokasi: { ...cur.lokasi, enabled: true, required: true },
    }),
  },
  {
    id: 'logistik_habis_pakai',
    name: 'Logistik, Suku Cadang & Perlengkapan (Consumables / Sparepart)',
    description: 'Menambahkan Satuan Barang, Lokasi Rak / Bin, Suhu Penyimpanan, dan Tanggal Kadaluarsa',
    badge: 'Gudang & Stok',
    customFields: [
      {
        id: 'satuan_unit',
        label: 'Satuan Barang (Pcs, Box, Roll, Set)',
        type: 'select',
        options: ['Pcs / Unit', 'Box / Dus', 'Roll / Gulung', 'Set / Pasang', 'Meter', 'Liter', 'Kg'],
        defaultValue: 'Pcs / Unit',
        required: true,
        showInTable: true,
        showInFilter: true,
        showInExport: true,
        tableColumnLabel: 'Satuan',
      },
      {
        id: 'kode_rak_bin',
        label: 'Kode Rak / Zona Bin Gudang',
        type: 'text',
        placeholder: 'RAK-B04 / BIN-12',
        required: false,
        showInTable: true,
        showInFilter: true,
        showInExport: true,
        tableColumnLabel: 'Rak / Bin',
      },
      {
        id: 'pemasok_utama',
        label: 'Pemasok / Principal',
        type: 'text',
        placeholder: 'Distributor Resmi',
        required: false,
        showInTable: false,
        showInFilter: false,
        showInExport: true,
        tableColumnLabel: 'Pemasok',
      },
    ],
    standardFieldsModifier: (cur) => ({
      jumlahStok: { ...cur.jumlahStok, enabled: true, required: true },
      serialNumber: { ...cur.serialNumber, enabled: false, required: false },
      kodeBarang: { ...cur.kodeBarang, enabled: true, required: true },
    }),
  },
];

export function applyPresetToCategorySchema(
  schema: CategorySchemaConfig,
  presetId: string,
): CategorySchemaConfig {
  const preset = CATEGORY_SCHEMA_PRESETS.find((p) => p.id === presetId);
  if (!preset) return schema;

  const newCustomFields: CategoryCustomFieldDefinition[] = [
    ...schema.customFields,
  ];
  let maxOrder = schema.customFields.reduce((max, f) => Math.max(max, f.order), 0);

  for (const pField of preset.customFields) {
    if (!newCustomFields.some((f) => f.id === pField.id)) {
      newCustomFields.push({
        ...pField,
        order: ++maxOrder,
      });
    }
  }

  const modifiedStandard = preset.standardFieldsModifier(schema.standardFields);
  const nextStandard: CategoryStandardFieldsConfig = {
    ...schema.standardFields,
    ...modifiedStandard,
  };

  const nextTableColumns = createDefaultTableColumns(schema.categoryId, newCustomFields);

  return {
    ...schema,
    standardFields: nextStandard,
    customFields: newCustomFields,
    tableColumns: nextTableColumns,
  };
}

export function normalizeCategorySchemaConfig(
  raw: unknown,
  fallbackCategoryId: string,
  categoryName?: string,
  qrPrefix: string = 'BRG',
): CategorySchemaConfig {
  const fallback = createDefaultCategorySchema(
    fallbackCategoryId,
    categoryName || fallbackCategoryId,
    qrPrefix,
  );

  if (!raw || typeof raw !== 'object') {
    return fallback;
  }

  const obj = raw as Partial<CategorySchemaConfig>;
  const categoryId = typeof obj.categoryId === 'string' && obj.categoryId.trim()
    ? obj.categoryId.trim()
    : fallbackCategoryId;
  const name = typeof obj.categoryName === 'string' && obj.categoryName.trim()
    ? obj.categoryName.trim()
    : categoryName || fallbackCategoryId;

  const rawStandard = (obj.standardFields && typeof obj.standardFields === 'object')
    ? (obj.standardFields as Partial<CategoryStandardFieldsConfig>)
    : {};

  const defStandard = createDefaultStandardFields(categoryId, qrPrefix);
  const standardFields: CategoryStandardFieldsConfig = {
    kodeBarang: {
      enabled: typeof rawStandard.kodeBarang?.enabled === 'boolean'
        ? rawStandard.kodeBarang.enabled
        : defStandard.kodeBarang.enabled,
      required: typeof rawStandard.kodeBarang?.required === 'boolean'
        ? rawStandard.kodeBarang.required
        : defStandard.kodeBarang.required,
      autoGenerate: typeof rawStandard.kodeBarang?.autoGenerate === 'boolean'
        ? rawStandard.kodeBarang.autoGenerate
        : defStandard.kodeBarang.autoGenerate,
      prefixOverride: typeof rawStandard.kodeBarang?.prefixOverride === 'string'
        ? rawStandard.kodeBarang.prefixOverride
        : defStandard.kodeBarang.prefixOverride,
      label: typeof rawStandard.kodeBarang?.label === 'string'
        ? rawStandard.kodeBarang.label
        : defStandard.kodeBarang.label,
    },
    serialNumber: {
      enabled: typeof rawStandard.serialNumber?.enabled === 'boolean'
        ? rawStandard.serialNumber.enabled
        : defStandard.serialNumber.enabled,
      required: typeof rawStandard.serialNumber?.required === 'boolean'
        ? rawStandard.serialNumber.required
        : defStandard.serialNumber.required,
      label: typeof rawStandard.serialNumber?.label === 'string'
        ? rawStandard.serialNumber.label
        : defStandard.serialNumber.label,
      placeholder: typeof rawStandard.serialNumber?.placeholder === 'string'
        ? rawStandard.serialNumber.placeholder
        : defStandard.serialNumber.placeholder,
    },
    modelBarang: {
      enabled: typeof rawStandard.modelBarang?.enabled === 'boolean'
        ? rawStandard.modelBarang.enabled
        : defStandard.modelBarang.enabled,
      required: typeof rawStandard.modelBarang?.required === 'boolean'
        ? rawStandard.modelBarang.required
        : defStandard.modelBarang.required,
      label: typeof rawStandard.modelBarang?.label === 'string'
        ? rawStandard.modelBarang.label
        : defStandard.modelBarang.label,
      placeholder: typeof rawStandard.modelBarang?.placeholder === 'string'
        ? rawStandard.modelBarang.placeholder
        : defStandard.modelBarang.placeholder,
    },
    pengguna: {
      enabled: typeof rawStandard.pengguna?.enabled === 'boolean'
        ? rawStandard.pengguna.enabled
        : defStandard.pengguna.enabled,
      required: typeof rawStandard.pengguna?.required === 'boolean'
        ? rawStandard.pengguna.required
        : defStandard.pengguna.required,
      label: typeof rawStandard.pengguna?.label === 'string'
        ? rawStandard.pengguna.label
        : defStandard.pengguna.label,
      placeholder: typeof rawStandard.pengguna?.placeholder === 'string'
        ? rawStandard.pengguna.placeholder
        : defStandard.pengguna.placeholder,
    },
    lokasi: {
      enabled: typeof rawStandard.lokasi?.enabled === 'boolean'
        ? rawStandard.lokasi.enabled
        : defStandard.lokasi.enabled,
      required: typeof rawStandard.lokasi?.required === 'boolean'
        ? rawStandard.lokasi.required
        : defStandard.lokasi.required,
      label: typeof rawStandard.lokasi?.label === 'string'
        ? rawStandard.lokasi.label
        : defStandard.lokasi.label,
      placeholder: typeof rawStandard.lokasi?.placeholder === 'string'
        ? rawStandard.lokasi.placeholder
        : defStandard.lokasi.placeholder,
    },
    ipAddress: {
      enabled: typeof rawStandard.ipAddress?.enabled === 'boolean'
        ? rawStandard.ipAddress.enabled
        : defStandard.ipAddress.enabled,
      required: typeof rawStandard.ipAddress?.required === 'boolean'
        ? rawStandard.ipAddress.required
        : defStandard.ipAddress.required,
      label: typeof rawStandard.ipAddress?.label === 'string'
        ? rawStandard.ipAddress.label
        : defStandard.ipAddress.label,
      placeholder: typeof rawStandard.ipAddress?.placeholder === 'string'
        ? rawStandard.ipAddress.placeholder
        : defStandard.ipAddress.placeholder,
    },
    noSimCard: {
      enabled: typeof rawStandard.noSimCard?.enabled === 'boolean'
        ? rawStandard.noSimCard.enabled
        : defStandard.noSimCard.enabled,
      required: typeof rawStandard.noSimCard?.required === 'boolean'
        ? rawStandard.noSimCard.required
        : defStandard.noSimCard.required,
      label: typeof rawStandard.noSimCard?.label === 'string'
        ? rawStandard.noSimCard.label
        : defStandard.noSimCard.label,
      placeholder: typeof rawStandard.noSimCard?.placeholder === 'string'
        ? rawStandard.noSimCard.placeholder
        : defStandard.noSimCard.placeholder,
    },
    idRadio: {
      enabled: typeof rawStandard.idRadio?.enabled === 'boolean'
        ? rawStandard.idRadio.enabled
        : defStandard.idRadio.enabled,
      required: typeof rawStandard.idRadio?.required === 'boolean'
        ? rawStandard.idRadio.required
        : defStandard.idRadio.required,
      label: typeof rawStandard.idRadio?.label === 'string'
        ? rawStandard.idRadio.label
        : defStandard.idRadio.label,
      placeholder: typeof rawStandard.idRadio?.placeholder === 'string'
        ? rawStandard.idRadio.placeholder
        : defStandard.idRadio.placeholder,
    },
    jumlahStok: {
      enabled: typeof rawStandard.jumlahStok?.enabled === 'boolean'
        ? rawStandard.jumlahStok.enabled
        : defStandard.jumlahStok.enabled,
      required: typeof rawStandard.jumlahStok?.required === 'boolean'
        ? rawStandard.jumlahStok.required
        : defStandard.jumlahStok.required,
      label: typeof rawStandard.jumlahStok?.label === 'string'
        ? rawStandard.jumlahStok.label
        : defStandard.jumlahStok.label,
    },
    gambar: {
      enabled: typeof rawStandard.gambar?.enabled === 'boolean'
        ? rawStandard.gambar.enabled
        : defStandard.gambar.enabled,
      required: typeof rawStandard.gambar?.required === 'boolean'
        ? rawStandard.gambar.required
        : defStandard.gambar.required,
      allowCamera: typeof rawStandard.gambar?.allowCamera === 'boolean'
        ? rawStandard.gambar.allowCamera
        : defStandard.gambar.allowCamera,
      label: typeof rawStandard.gambar?.label === 'string'
        ? rawStandard.gambar.label
        : defStandard.gambar.label,
    },
    keterangan: {
      enabled: typeof rawStandard.keterangan?.enabled === 'boolean'
        ? rawStandard.keterangan.enabled
        : defStandard.keterangan.enabled,
      required: typeof rawStandard.keterangan?.required === 'boolean'
        ? rawStandard.keterangan.required
        : defStandard.keterangan.required,
      label: typeof rawStandard.keterangan?.label === 'string'
        ? rawStandard.keterangan.label
        : defStandard.keterangan.label,
      placeholder: typeof rawStandard.keterangan?.placeholder === 'string'
        ? rawStandard.keterangan.placeholder
        : defStandard.keterangan.placeholder,
    },
  };

  const customFields: CategoryCustomFieldDefinition[] = [];
  if (Array.isArray(obj.customFields)) {
    const seenIds = new Set<string>();
    for (let i = 0; i < obj.customFields.length; i++) {
      const f = obj.customFields[i];
      if (!f || typeof f !== 'object') continue;
      const rawId = typeof f.id === 'string' ? f.id.trim() : '';
      const cleanId = rawId
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '_')
        .slice(0, 40) || `field_${i + 1}`;
      if (seenIds.has(cleanId)) continue;
      seenIds.add(cleanId);

      const label = typeof f.label === 'string' && f.label.trim()
        ? f.label.trim().slice(0, 80)
        : `Kolom ${i + 1}`;

      const type = (
        [
          'text',
          'number',
          'select',
          'multiselect',
          'date',
          'textarea',
          'boolean',
          'currency',
          'url',
          'badge_select',
        ] as const
      ).includes(f.type)
        ? f.type
        : 'text';

      const options = Array.isArray(f.options)
        ? f.options.map((o: any) => String(o).trim()).filter(Boolean).slice(0, 30)
        : [];

      customFields.push({
        id: cleanId,
        label,
        type,
        placeholder: typeof f.placeholder === 'string' ? f.placeholder.slice(0, 100) : '',
        hint: typeof f.hint === 'string' ? f.hint.slice(0, 150) : '',
        required: Boolean(f.required),
        options,
        defaultValue: f.defaultValue ?? (type === 'boolean' ? false : ''),
        unit: typeof f.unit === 'string' ? f.unit.slice(0, 20) : '',
        showInTable: f.showInTable !== false,
        showInFilter: f.showInFilter !== false,
        showInExport: f.showInExport !== false,
        tableColumnLabel: typeof f.tableColumnLabel === 'string' && f.tableColumnLabel.trim()
          ? f.tableColumnLabel.trim().slice(0, 60)
          : label,
        tableColumnWidth: f.tableColumnWidth || 'auto',
        order: typeof f.order === 'number' ? f.order : i + 1,
      });
    }
  }

  let tableColumns: CategoryTableColumnConfig[] = [];
  if (Array.isArray(obj.tableColumns) && obj.tableColumns.length > 0) {
    tableColumns = obj.tableColumns.map((col, idx) => ({
      columnKey: String(col.columnKey || `col_${idx}`),
      label: String(col.label || col.columnKey || `Kolom ${idx + 1}`).slice(0, 60),
      visible: Boolean(col.visible),
      order: typeof col.order === 'number' ? col.order : idx + 1,
      align: col.align === 'center' || col.align === 'right' ? col.align : 'left',
      isCustomField: Boolean(col.isCustomField),
      ...(typeof col.customFieldId === 'string' && col.customFieldId.trim()
        ? { customFieldId: col.customFieldId.trim() }
        : {}),
    }));
  } else {
    tableColumns = createDefaultTableColumns(categoryId, customFields);
  }

  return {
    categoryId,
    categoryName: name,
    standardFields,
    customFields,
    tableColumns,
    ...(typeof obj.updatedBy === 'string' && obj.updatedBy ? { updatedBy: obj.updatedBy } : {}),
    ...(typeof obj.updatedByEmail === 'string' && obj.updatedByEmail
      ? { updatedByEmail: obj.updatedByEmail }
      : {}),
    ...(typeof obj.updatedAt === 'string' && obj.updatedAt ? { updatedAt: obj.updatedAt } : {}),
  };
}

export function getEffectiveCategorySchema(
  categoryId: string,
  schemas?: Record<string, CategorySchemaConfig> | null,
  categoryRecord?: InventoryCategoryRecord | null,
): CategorySchemaConfig {
  const cleanId = (categoryId || '').trim().toLowerCase();
  const raw = schemas?.[cleanId] ?? schemas?.[categoryId];
  const name = categoryRecord?.namaKategori || categoryId;
  const prefix = categoryRecord?.kodeKategori || 'BRG';

  if (raw) {
    return normalizeCategorySchemaConfig(raw, cleanId, name, prefix);
  }

  return createDefaultCategorySchema(cleanId, name, prefix);
}

export function loadCategorySchemasFromCache(): Record<string, CategorySchemaConfig> {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const result: Record<string, CategorySchemaConfig> = {};
      for (const [k, v] of Object.entries(parsed)) {
        result[k.toLowerCase()] = normalizeCategorySchemaConfig(v, k);
      }
      return result;
    }
  } catch {
    // Ignore cache load failure
  }
  return {};
}

export function saveCategorySchemasToCache(
  schemas: Record<string, CategorySchemaConfig>,
): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(schemas));
  } catch {
    // Ignore cache save failure
  }
}

export function formatCustomFieldValue(
  value: unknown,
  field?: Pick<CategoryCustomFieldDefinition, 'type' | 'unit'>,
): string {
  if (value === undefined || value === null || value === '') return '';
  if (Array.isArray(value)) {
    return value
      .map((v) => String(v ?? '').trim())
      .filter(Boolean)
      .join(', ');
  }
  if (field?.type === 'boolean' || typeof value === 'boolean') {
    return value === true || value === 'true' ? 'Ya' : 'Tidak';
  }
  if (field?.type === 'currency') {
    const num = Number(String(value).replace(/[^0-9.-]/g, ''));
    if (Number.isFinite(num) && String(value).trim() !== '') {
      return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
      }).format(num);
    }
  }
  if (field?.type === 'number' && field.unit) {
    return `${String(value).trim()} ${field.unit}`.trim();
  }
  return String(value).trim();
}
