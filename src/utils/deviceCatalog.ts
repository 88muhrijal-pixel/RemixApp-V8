import hhtImg from '../assets/images/device_hht_terminal_1795032744455.jpg';
import pagerImg from '../assets/images/device_pager_receiver_1795032745025.jpg';
import radioHtImg from '../assets/images/device_radio_ht_1795032744182.jpg';
import radioRigImg from '../assets/images/device_radio_rig_1795032743653.jpg';
import vmtImg from '../assets/images/device_vmt_terminal_1795032745783.jpg';
import type {
  InventoryCategoryRecord,
  InventoryItem,
} from '../types/inventory';

export type BuiltinDeviceCategoryId = 'ht' | 'rig' | 'hht' | 'pager' | 'vmt';
export type DeviceCategoryId = BuiltinDeviceCategoryId | (string & {});

export interface DeviceCategorySpecGroup {
  label: string;
  options: string[];
}

export interface DeviceCategoryDefinition {
  id: DeviceCategoryId;
  orderNumber: string;
  menuLabel: string;
  shortTitle: string;
  fullTitle: string;
  defaultNamaBarang: string;
  qrPrefix: string;
  description: string;
  imageSrc: string;
  suggestedModels: string[];
  specGroups: DeviceCategorySpecGroup[];
  extraSpecLabel: string;
  extraSpecPlaceholder: string;
  penggunaLabel: string;
  penggunaPlaceholder: string;
  snPlaceholder: string;
  keywords: string[];
}

export const DEVICE_INPUT_CATEGORIES: DeviceCategoryDefinition[] = [
  {
    id: 'ht',
    orderNumber: '01',
    menuLabel: 'Input Barang Radio Handy Talky (HT)',
    shortTitle: 'Radio Handy Talky (HT)',
    fullTitle: 'Radio Handy Talky (HT)',
    defaultNamaBarang: 'Radio Handy Talky (HT)',
    qrPrefix: 'HT',
    description:
      'Perangkat radio komunikasi genggam portabel VHF/UHF untuk patroli, keamanan, dan koordinasi operasional lapangan.',
    imageSrc: radioHtImg,
    suggestedModels: [
      'Motorola XiR P3688',
      'Motorola XiR P6600i',
      'Motorola GP338',
      'Icom IC-V80',
      'Hytera PD405',
      'Kenwood TK-3000',
    ],
    specGroups: [
      {
        label: 'Pita Frekuensi',
        options: ['VHF (136–174 MHz)', 'UHF (400–470 MHz)', 'Dual Band'],
      },
      {
        label: 'Kelengkapan',
        options: ['Full Set + Charger', 'Unit + Baterai + Antena', 'Dengan Earset PTT'],
      },
    ],
    extraSpecLabel: 'Frekuensi / Kanal (Opsional)',
    extraSpecPlaceholder: 'Contoh: CH-01 Security · 155.325 MHz',
    penggunaLabel: 'Pengguna / Pos / Regu',
    penggunaPlaceholder: 'Contoh: Regu Patroli 1 / Security Gate A',
    snPlaceholder: 'Contoh: HT-84920112',
    keywords: ['handy talky', 'handy talkie', 'radio ht', 'walkie talky', '(ht)', 'xir p', 'gp338', 'ic-v80', 'pd405'],
  },
  {
    id: 'rig',
    orderNumber: '02',
    menuLabel: 'Input Barang Radio RIG',
    shortTitle: 'Radio RIG',
    fullTitle: 'Radio RIG (Mobile / Base Transceiver)',
    defaultNamaBarang: 'Radio RIG',
    qrPrefix: 'RIG',
    description:
      'Transceiver radio berdaya tinggi yang dipasang pada kendaraan operasional maupun meja ruang kontrol (base station).',
    imageSrc: radioRigImg,
    suggestedModels: [
      'Motorola XiR M3688',
      'Motorola GM338',
      'Icom IC-2300H',
      'Alinco DR-135MKIII',
      'Kenwood TM-281A',
    ],
    specGroups: [
      {
        label: 'Pita & Daya Pancar',
        options: ['VHF 45W', 'UHF 40W', 'Base Station 50W'],
      },
      {
        label: 'Tipe Instalasi',
        options: ['Kendaraan Patroli', 'Base Station Posko', 'Alat Berat'],
      },
    ],
    extraSpecLabel: 'Nomor Lambung / Frekuensi (Opsional)',
    extraSpecPlaceholder: 'Contoh: Mobil Ops 02 · CH Dispatch VHF',
    penggunaLabel: 'Kendaraan / Ruang Kontrol',
    penggunaPlaceholder: 'Contoh: Mobil Patroli 02 / Ruang Dispatch Utama',
    snPlaceholder: 'Contoh: RIG-30948122',
    keywords: ['radio rig', 'transceiver', 'xir m', 'gm338', 'ic-2300', 'dr-135', 'tm-281', 'rig'],
  },
  {
    id: 'hht',
    orderNumber: '03',
    menuLabel: 'Input Barang HHT',
    shortTitle: 'HHT',
    fullTitle: 'HHT (Handheld Terminal)',
    defaultNamaBarang: 'HHT (Handheld Terminal)',
    qrPrefix: 'HHT',
    description:
      'Terminal komputer genggam industri (PDA / Barcode & RFID Scanner) untuk gudang, logistik, dan pencatatan lapangan.',
    imageSrc: hhtImg,
    suggestedModels: [
      'Zebra TC21',
      'Zebra MC3300x',
      'Honeywell ScanPal EDA51',
      'Urovo DT50',
      'Datalogic Memor 10',
    ],
    specGroups: [
      {
        label: 'Modul Pemindai',
        options: ['2D Imager Barcode', 'RFID UHF + 2D', '1D Laser Long-Range'],
      },
      {
        label: 'Konektivitas',
        options: ['Wi-Fi + 4G LTE', 'Wi-Fi Only', 'Wi-Fi + Cradle'],
      },
    ],
    extraSpecLabel: 'OS / Kode Zona Gudang (Opsional)',
    extraSpecPlaceholder: 'Contoh: Android 11 · Gudang Inbound',
    penggunaLabel: 'Operator / Area Gudang',
    penggunaPlaceholder: 'Contoh: Operator Inbound Gudang A / Tim Stock Opname',
    snPlaceholder: 'Contoh: HHT-21094877',
    keywords: ['hht', 'handheld terminal', 'pda', 'zebra tc', 'mc3300', 'eda51', 'urovo', 'memor'],
  },
  {
    id: 'pager',
    orderNumber: '04',
    menuLabel: 'Input Barang Pager (Pageer)',
    shortTitle: 'Pager (Pageer)',
    fullTitle: 'Pager / Pageer (Wireless Dispatch Receiver)',
    defaultNamaBarang: 'Pager',
    qrPrefix: 'PGR',
    description:
      'Perangkat penerima pesan panggil nirkabel (Pageer / Pager) untuk peringatan cepat tim siaga, teknis, maupun medis.',
    imageSrc: pagerImg,
    suggestedModels: [
      'Motorola Advisor TPG2200',
      'Motorola Minitor VI',
      'Apollo Gold AL-A24',
      'Unication Alpha Elegant',
    ],
    specGroups: [
      {
        label: 'Protokol & Pita',
        options: ['POCSAG VHF', 'POCSAG UHF', 'TETRA Pager'],
      },
      {
        label: 'Mode Peringatan',
        options: ['Getar + Nada + Teks', 'Suara Prioritas', 'Belt Clip + Charger'],
      },
    ],
    extraSpecLabel: 'Capcode / ID Pager (Opsional)',
    extraSpecPlaceholder: 'Contoh: CAP 120458 · Grup Siaga A',
    penggunaLabel: 'Petugas / Tim Siaga',
    penggunaPlaceholder: 'Contoh: Dokter Jaga IGD / Teknisi On-Call Shift Malam',
    snPlaceholder: 'Contoh: PGR-55019283',
    keywords: ['pager', 'pageer', 'tpg2200', 'minitor', 'apollo gold', 'unication', 'pocsag'],
  },
  {
    id: 'vmt',
    orderNumber: '05',
    menuLabel: 'Input Barang VMT',
    shortTitle: 'VMT',
    fullTitle: 'VMT (Vehicle Mount Terminal)',
    defaultNamaBarang: 'VMT (Vehicle Mount Terminal)',
    qrPrefix: 'VMT',
    description:
      'Komputer terminal industri tahan getaran yang terpasang permanen di kabin forklift, truk tambang, crane, atau alat berat.',
    imageSrc: vmtImg,
    suggestedModels: [
      'Zebra VC8300',
      'Honeywell Thor VM1A',
      'Advantech DLT-V72',
      'Winmate FM10Q',
      'Datalogic Rhino II',
    ],
    specGroups: [
      {
        label: 'Ukuran & Daya',
        options: ['10.4" · 12–48V DC', '8" · 12–24V DC', '12.1" · Heavy Duty'],
      },
      {
        label: 'Kabin / Dudukan',
        options: ['RAM Mount + Antena Eksternal', 'Bracket Forklift', 'Docking Kabin Truk'],
      },
    ],
    extraSpecLabel: 'No. Unit / Lambung Kendaraan (Opsional)',
    extraSpecPlaceholder: 'Contoh: Forklift FL-07 / Haul Truck HT-12',
    penggunaLabel: 'Unit Kendaraan / Operator',
    penggunaPlaceholder: 'Contoh: Forklift FL-07 / Reach Stacker RS-03',
    snPlaceholder: 'Contoh: VMT-77281904',
    keywords: ['vmt', 'vehicle mount', 'vc8300', 'thor vm1a', 'dlt-v72', 'fm10q', 'rhino ii'],
  },
];

const BUILTIN_MAP = new Map<string, DeviceCategoryDefinition>(
  DEVICE_INPUT_CATEGORIES.map((c) => [c.id, c]),
);

export const BUILTIN_DEVICE_CATEGORY_SLUGS = new Set<string>(
  DEVICE_INPUT_CATEGORIES.map((c) => c.id),
);

export function isBuiltinDeviceCategorySlug(slug: string): boolean {
  return BUILTIN_DEVICE_CATEGORY_SLUGS.has(slug.trim().toLowerCase());
}

export function buildActiveDeviceCategories(
  records?: InventoryCategoryRecord[] | null,
): DeviceCategoryDefinition[] {
  if (!records || records.length === 0) {
    return DEVICE_INPUT_CATEGORIES;
  }

  const activeRecords = [...records]
    .filter((r) => r.aktif)
    .sort(
      (a, b) =>
        a.urutan - b.urutan ||
        a.namaKategori.localeCompare(b.namaKategori, 'id'),
    );

  if (activeRecords.length === 0) {
    return DEVICE_INPUT_CATEGORIES;
  }

  return activeRecords.map((rec, idx) => {
    const slug = (rec.slug || rec.id || '').trim().toLowerCase();
    const builtin = BUILTIN_MAP.get(slug);
    const orderNumber = String(idx + 1).padStart(2, '0');
    const cleanName = rec.namaKategori.trim();
    const cleanCode = rec.kodeKategori.trim().toUpperCase() || 'CAT';
    const keywords =
      rec.kataKunci.length > 0
        ? rec.kataKunci.map((k) => k.toLowerCase())
        : [cleanName.toLowerCase(), cleanCode.toLowerCase()];

    if (builtin) {
      return {
        ...builtin,
        orderNumber,
        shortTitle:
          cleanName === builtin.defaultNamaBarang
            ? builtin.shortTitle
            : cleanName,
        fullTitle: cleanName,
        defaultNamaBarang: cleanName,
        qrPrefix: cleanCode,
        description: rec.keterangan || builtin.description,
        suggestedModels:
          rec.modelSaran.length > 0 ? rec.modelSaran : builtin.suggestedModels,
        keywords,
      };
    }

    return {
      id: rec.slug || rec.id,
      orderNumber,
      menuLabel: `Input Barang ${cleanName}`,
      shortTitle: cleanName,
      fullTitle: cleanName,
      defaultNamaBarang: cleanName,
      qrPrefix: cleanCode,
      description:
        rec.keterangan || `Kategori perangkat ${cleanName} (${cleanCode}).`,
      imageSrc: radioHtImg,
      suggestedModels: rec.modelSaran,
      specGroups: [],
      extraSpecLabel: 'Keterangan Tambahan (Opsional)',
      extraSpecPlaceholder: 'Catatan spesifikasi unit',
      penggunaLabel: 'Pengguna / Penanggung Jawab',
      penggunaPlaceholder: 'Nama karyawan / divisi (opsional)',
      snPlaceholder: `Contoh: ${cleanCode}-0001`,
      keywords,
    };
  });
}

export function getDeviceCategoryById(
  id?: string | null,
  categories: DeviceCategoryDefinition[] = DEVICE_INPUT_CATEGORIES,
): DeviceCategoryDefinition {
  const clean = (id ?? '').trim().toLowerCase();
  return (
    categories.find((cat) => cat.id.toLowerCase() === clean) ??
    BUILTIN_MAP.get(clean) ??
    categories[0] ??
    DEVICE_INPUT_CATEGORIES[0]
  );
}

export function matchItemToDeviceCategory(
  item: Pick<InventoryItem, 'namaBarang' | 'modelBarang' | 'qrcode'> & {
    kodeBarang?: string;
  },
  categories: DeviceCategoryDefinition[] = DEVICE_INPUT_CATEGORIES,
): DeviceCategoryId | null {
  const cleanKode = (item.kodeBarang ?? '').trim().toLowerCase();
  if (cleanKode) {
    if (/^hht[\s_-]*\d*/i.test(cleanKode)) return 'hht';
    if (/^(?:pageer|pager|pgr)[\s_-]*\d*/i.test(cleanKode)) return 'pager';
    if (/^vmt[\s_-]*\d*/i.test(cleanKode)) return 'vmt';
    for (const cat of categories) {
      const prefix = cat.qrPrefix.trim().toLowerCase();
      if (prefix && new RegExp(`^${escapeRegExp(prefix)}[\\s_-]*\\d+$`, 'i').test(cleanKode)) {
        return cat.id;
      }
    }
  }

  const haystack = `${item.namaBarang} ${item.modelBarang} ${item.qrcode} ${item.kodeBarang ?? ''}`
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

  if (!haystack) return null;

  const qr = item.qrcode.trim().toUpperCase();
  for (const cat of categories) {
    const prefix = `${cat.qrPrefix.trim().toUpperCase()}|`;
    if (prefix.length > 1 && qr.startsWith(prefix)) {
      return cat.id;
    }
  }

  // Exact namaBarang match first (critical for custom categories)
  const cleanNamaLower = item.namaBarang.trim().toLowerCase();
  for (const cat of categories) {
    if (
      cleanNamaLower === cat.defaultNamaBarang.trim().toLowerCase() ||
      cleanNamaLower === cat.shortTitle.trim().toLowerCase()
    ) {
      return cat.id;
    }
  }

  // Prioritize specific multi-letter acronyms before short 'ht'
  const priorityWeight = (id: string) => {
    const lower = id.toLowerCase();
    if (lower === 'ht') return 10;
    if (lower === 'vmt' || lower === 'hht' || lower === 'rig' || lower === 'pager') {
      return 1;
    }
    return 0;
  };
  const ordered = [...categories].sort(
    (a, b) => priorityWeight(a.id) - priorityWeight(b.id),
  );

  for (const cat of ordered) {
    if (cat.keywords.some((kw) => kw && haystack.includes(kw.toLowerCase()))) {
      return cat.id;
    }
  }
  if (
    categories.some((c) => c.id === 'ht') &&
    /\bht\b/i.test(item.namaBarang)
  ) {
    return 'ht';
  }
  return null;
}

function isTargetKodeBarangCategory(
  cat?: Pick<
    DeviceCategoryDefinition,
    'id' | 'qrPrefix' | 'shortTitle' | 'defaultNamaBarang' | 'fullTitle' | 'keywords'
  > | null,
): boolean {
  if (!cat) return false;
  const idLower = cat.id.trim().toLowerCase();
  if (
    idLower === 'hht' ||
    idLower === 'pager' ||
    idLower === 'pageer' ||
    idLower === 'vmt'
  ) {
    return true;
  }
  const prefixUpper = cat.qrPrefix.trim().toUpperCase();
  if (
    prefixUpper === 'HHT' ||
    prefixUpper === 'PGR' ||
    prefixUpper === 'PAGER' ||
    prefixUpper === 'PAGEER' ||
    prefixUpper === 'VMT'
  ) {
    return true;
  }
  const titleText =
    `${cat.shortTitle} ${cat.defaultNamaBarang} ${cat.fullTitle ?? ''} ${(cat.keywords ?? []).join(' ')}`.toLowerCase();
  return /\b(hht|pager|pageer|vmt)\b|handheld\s+terminal|vehicle\s+mount/i.test(
    titleText,
  );
}

export function requiresKodeBarangForCategory(
  params: {
    selectedCategoryId?: string | null;
    namaBarang?: string;
    modelBarang?: string;
    qrcode?: string;
  },
  categories: DeviceCategoryDefinition[] = DEVICE_INPUT_CATEGORIES,
): boolean {
  const cleanSelectedId = (params.selectedCategoryId ?? '').trim().toLowerCase();
  if (cleanSelectedId) {
    const selectedCat =
      categories.find((c) => c.id.toLowerCase() === cleanSelectedId) ??
      BUILTIN_MAP.get(cleanSelectedId) ??
      null;
    if (isTargetKodeBarangCategory(selectedCat)) {
      return true;
    }
    if (
      cleanSelectedId === 'hht' ||
      cleanSelectedId === 'pager' ||
      cleanSelectedId === 'pageer' ||
      cleanSelectedId === 'vmt'
    ) {
      return true;
    }
  }

  const nama = (params.namaBarang ?? '').trim();
  const model = (params.modelBarang ?? '').trim();
  const qrcode = (params.qrcode ?? '').trim();

  if (
    nama &&
    /\b(hht|pager|pageer|vmt)\b|handheld\s+terminal|vehicle\s+mount/i.test(nama)
  ) {
    return true;
  }

  const matchedId = matchItemToDeviceCategory(
    { namaBarang: nama, modelBarang: model, qrcode },
    categories,
  );
  if (!matchedId) return false;

  const matchedCat =
    categories.find((c) => c.id.toLowerCase() === matchedId.toLowerCase()) ??
    BUILTIN_MAP.get(matchedId.toLowerCase()) ??
    null;
  return (
    isTargetKodeBarangCategory(matchedCat) ||
    matchedId.toLowerCase() === 'hht' ||
    matchedId.toLowerCase() === 'pager' ||
    matchedId.toLowerCase() === 'pageer' ||
    matchedId.toLowerCase() === 'vmt'
  );
}

export function requiresNetworkSimForCategory(
  params: {
    selectedCategoryId?: string | null;
    namaBarang?: string;
    modelBarang?: string;
    qrcode?: string;
  },
  categories: DeviceCategoryDefinition[] = DEVICE_INPUT_CATEGORIES,
): boolean {
  return requiresKodeBarangForCategory(params, categories);
}

function isTargetIdRadioCategory(
  cat?: Pick<
    DeviceCategoryDefinition,
    'id' | 'qrPrefix' | 'shortTitle' | 'defaultNamaBarang' | 'fullTitle' | 'keywords'
  > | null,
): boolean {
  if (!cat) return false;
  const idLower = cat.id.trim().toLowerCase();
  if (idLower === 'ht' || idLower === 'rig') {
    return true;
  }
  const prefixUpper = cat.qrPrefix.trim().toUpperCase();
  if (prefixUpper === 'HT' || prefixUpper === 'RIG') {
    return true;
  }
  const titleText =
    `${cat.shortTitle} ${cat.defaultNamaBarang} ${cat.fullTitle ?? ''} ${(cat.keywords ?? []).join(' ')}`.toLowerCase();
  return /\b(ht|rig)\b|handy\s*talky|radio\s+ht|radio\s+rig|walkie\s*talkie/i.test(
    titleText,
  );
}

export function requiresIdRadioForCategory(
  params: {
    selectedCategoryId?: string | null;
    namaBarang?: string;
    modelBarang?: string;
    qrcode?: string;
  },
  categories: DeviceCategoryDefinition[] = DEVICE_INPUT_CATEGORIES,
): boolean {
  const cleanSelectedId = (params.selectedCategoryId ?? '').trim().toLowerCase();
  if (cleanSelectedId) {
    const selectedCat =
      categories.find((c) => c.id.toLowerCase() === cleanSelectedId) ??
      BUILTIN_MAP.get(cleanSelectedId) ??
      null;
    if (isTargetIdRadioCategory(selectedCat)) {
      return true;
    }
    if (cleanSelectedId === 'ht' || cleanSelectedId === 'rig') {
      return true;
    }
  }

  const nama = (params.namaBarang ?? '').trim();
  const model = (params.modelBarang ?? '').trim();
  const qrcode = (params.qrcode ?? '').trim();

  if (
    nama &&
    /\b(ht|rig)\b|handy\s*talky|radio\s+ht|radio\s+rig|walkie\s*talkie/i.test(nama)
  ) {
    return true;
  }

  const matchedId = matchItemToDeviceCategory(
    { namaBarang: nama, modelBarang: model, qrcode },
    categories,
  );
  if (!matchedId) return false;

  const matchedCat =
    categories.find((c) => c.id.toLowerCase() === matchedId.toLowerCase()) ??
    BUILTIN_MAP.get(matchedId.toLowerCase()) ??
    null;
  return (
    isTargetIdRadioCategory(matchedCat) ||
    matchedId.toLowerCase() === 'ht' ||
    matchedId.toLowerCase() === 'rig'
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function resolveKodeBarangPrefix(
  params: {
    selectedCategoryId?: string | null;
    namaBarang?: string;
    modelBarang?: string;
    qrcode?: string;
  },
  categories: DeviceCategoryDefinition[] = DEVICE_INPUT_CATEGORIES,
): string | null {
  if (!requiresKodeBarangForCategory(params, categories)) {
    return null;
  }

  const cleanSelectedId = (params.selectedCategoryId ?? '').trim().toLowerCase();
  const selectedCat = cleanSelectedId
    ? (categories.find((c) => c.id.toLowerCase() === cleanSelectedId) ??
        BUILTIN_MAP.get(cleanSelectedId) ??
        null)
    : null;

  const nama = (params.namaBarang ?? '').trim();
  const model = (params.modelBarang ?? '').trim();
  const qrcode = (params.qrcode ?? '').trim();

  const matchedId =
    selectedCat?.id ??
    matchItemToDeviceCategory(
      { namaBarang: nama, modelBarang: model, qrcode },
      categories,
    ) ??
    cleanSelectedId;
  const matchedCat =
    selectedCat ??
    (matchedId
      ? (categories.find((c) => c.id.toLowerCase() === matchedId.toLowerCase()) ??
          BUILTIN_MAP.get(matchedId.toLowerCase()) ??
          null)
      : null);

  const combined =
    `${matchedId ?? ''} ${matchedCat?.qrPrefix ?? ''} ${matchedCat?.shortTitle ?? ''} ${matchedCat?.defaultNamaBarang ?? ''} ${nama}`.toLowerCase();

  if (
    matchedId?.toLowerCase() === 'hht' ||
    matchedCat?.qrPrefix.trim().toUpperCase() === 'HHT' ||
    /\bhht\b|handheld\s+terminal/i.test(combined)
  ) {
    return 'HHT';
  }
  if (
    matchedId?.toLowerCase() === 'pager' ||
    matchedId?.toLowerCase() === 'pageer' ||
    matchedCat?.qrPrefix.trim().toUpperCase() === 'PGR' ||
    matchedCat?.qrPrefix.trim().toUpperCase() === 'PAGER' ||
    matchedCat?.qrPrefix.trim().toUpperCase() === 'PAGEER' ||
    /\b(pager|pageer)\b/i.test(combined)
  ) {
    return 'Pageer';
  }
  if (
    matchedId?.toLowerCase() === 'vmt' ||
    matchedCat?.qrPrefix.trim().toUpperCase() === 'VMT' ||
    /\bvmt\b|vehicle\s+mount/i.test(combined)
  ) {
    return 'VMT';
  }

  const fallbackRaw = (
    matchedCat?.shortTitle ||
    nama ||
    matchedCat?.qrPrefix ||
    'BRG'
  )
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 12);
  return fallbackRaw || 'BRG';
}

export function computeNextSequentialKodeBarang(
  prefix: string,
  existingCodes: Array<string | undefined | null>,
): string {
  const cleanPrefix = prefix.trim();
  if (!cleanPrefix) return '';

  const isPageerFamily = cleanPrefix.toLowerCase() === 'pageer';
  const pattern = isPageerFamily
    ? /^(?:pageer|pager)[\s_-]*0*(\d+)$/i
    : new RegExp(`^${escapeRegExp(cleanPrefix)}[\\s_-]*0*(\\d+)$`, 'i');

  const usedNumbers = new Set<number>();
  const exactUsedSet = new Set<string>();

  for (const rawCode of existingCodes) {
    const trimmed = (rawCode ?? '').trim();
    if (!trimmed) continue;
    exactUsedSet.add(trimmed.toLowerCase());
    const match = trimmed.match(pattern);
    if (match?.[1]) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        usedNumbers.add(parsed);
      }
    }
  }

  let nextNum = 1;
  while (
    usedNumbers.has(nextNum) ||
    exactUsedSet.has(
      `${cleanPrefix}${String(nextNum).padStart(3, '0')}`.toLowerCase(),
    )
  ) {
    nextNum += 1;
  }

  return `${cleanPrefix}${String(nextNum).padStart(3, '0')}`;
}
