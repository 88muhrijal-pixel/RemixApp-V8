/**
 * Master Data Katalog Lokasi Tujuan untuk Sistem Inventaris & Mutasi Barang
 * Menyediakan data tabel lengkap lokasi tujuan, kode standar, kategori, gedung, PIC, kontak, dan kapasitas.
 */

export type LocationCategory =
  | 'Gudang & Logistik'
  | 'Pusat Data & Server'
  | 'Operasional Lapangan'
  | 'Keamanan & Posko'
  | 'Workshop & Servis'
  | 'Kantor & Manajemen'
  | 'Quality Control'
  | 'Karantina & Afkir'
  | 'Transportasi & Armada';

export type LocationStatus =
  | 'Aktif / Siaga'
  | 'Kapasitas Penuh'
  | 'Siaga 24 Jam'
  | 'Maintenance / Terbatas';

export const LOCATION_CATEGORY_LIST: LocationCategory[] = [
  'Gudang & Logistik',
  'Pusat Data & Server',
  'Operasional Lapangan',
  'Keamanan & Posko',
  'Workshop & Servis',
  'Kantor & Manajemen',
  'Quality Control',
  'Karantina & Afkir',
  'Transportasi & Armada',
];

export const LOCATION_STATUS_LIST: LocationStatus[] = [
  'Aktif / Siaga',
  'Siaga 24 Jam',
  'Kapasitas Penuh',
  'Maintenance / Terbatas',
];

export interface LocationRecord {
  id: string;
  ownerId?: string;
  kode: string;
  nama: string;
  kategori: LocationCategory | string;
  gedung: string;
  lantaiZona: string;
  pic: string;
  kontak: string;
  akses: string;
  kapasitas: string;
  status: LocationStatus;
  deskripsi: string;
  urutan?: number;
  isDefault?: boolean;
  isCustom?: boolean;
}

export interface LocationFormInput {
  kode: string;
  nama: string;
  kategori: string;
  gedung: string;
  lantaiZona: string;
  pic: string;
  kontak: string;
  akses: string;
  kapasitas: string;
  status: LocationStatus;
  deskripsi: string;
  urutan?: number;
}

export const DEFAULT_MASTER_LOCATIONS: LocationRecord[] = [
  {
    id: 'loc-gud-01',
    kode: 'LOK-GUD-01',
    nama: 'Gudang Utama (Central Warehouse)',
    kategori: 'Gudang & Logistik',
    gedung: 'Gedung Logistik Sentral',
    lantaiZona: 'Lantai 1 - Rak Utama Blok A1 s/d D4',
    pic: 'Budi Santoso, S.T. (Kepala Gudang)',
    kontak: 'Ext. 101 / 0812-8899-1001',
    akses: 'Akses Bebas Staf Berizin',
    kapasitas: 'Kapasitas 350 Unit / 24 Rak Baja',
    status: 'Aktif / Siaga',
    deskripsi: 'Pusat penyimpanan utama seluruh aset perangkat HT, Rig, HHT, Pager, dan suku cadang aktif perusahaan.',
    urutan: 1,
    isDefault: true,
  },
  {
    id: 'loc-gud-02',
    kode: 'LOK-GUD-02',
    nama: 'Gudang Transit & Bongkar Muat',
    kategori: 'Gudang & Logistik',
    gedung: 'Gedung Logistik Sentral',
    lantaiZona: 'Lantai 1 - Staging Bay & Loading Dock',
    pic: 'Rudi Hermawan (Spv Distribusi)',
    kontak: 'Ext. 104 / 0812-7711-2200',
    akses: 'Akses Terbuka Jam Kerja',
    kapasitas: 'Area Staging 120 Box / Palet',
    status: 'Aktif / Siaga',
    deskripsi: 'Area transit penampungan sementara sebelum distribusi, verifikasi penerimaan barang baru dan mutasi antar cabang.',
    urutan: 2,
    isDefault: true,
  },
  {
    id: 'loc-srv-01',
    kode: 'LOK-SRV-01',
    nama: 'Ruang Server 1 (Primary Data Center)',
    kategori: 'Pusat Data & Server',
    gedung: 'Gedung IT Sentral',
    lantaiZona: 'Lantai 2 - Rack Server 42U Cold Aisle',
    pic: 'Aris Munandar (IT SecOps Lead)',
    kontak: 'Ext. 201 / 0811-3322-2002',
    akses: 'Area Terbatas (Biometrik & PIN)',
    kapasitas: '12 Rack Server 42U & 60 Unit Perangkat IT',
    status: 'Siaga 24 Jam',
    deskripsi: 'Ruang pusat data server utama, network switch core, gateway radio IP, dan server basis data tersentralisasi.',
    urutan: 3,
    isDefault: true,
  },
  {
    id: 'loc-srv-02',
    kode: 'LOK-SRV-02',
    nama: 'Ruang Server 2 (DRC & Backup Hub)',
    kategori: 'Pusat Data & Server',
    gedung: 'Gedung Cadangan Annex',
    lantaiZona: 'Lantai 1 - Ruang Server DRC',
    pic: 'Fahmi Irawan (IT SysAdmin)',
    kontak: 'Ext. 204 / 0813-2211-9988',
    akses: 'Area Terbatas (Kartu RFID)',
    kapasitas: '8 Rack Server 42U & Unit Redundant',
    status: 'Siaga 24 Jam',
    deskripsi: 'Fasilitas Disaster Recovery Center, server cadangan, UPS industri, dan terminal repeater radio sekunder.',
    urutan: 4,
    isDefault: true,
  },
  {
    id: 'loc-ops-01',
    kode: 'LOK-OPS-01',
    nama: 'Operasional Lapangan - Site Utama',
    kategori: 'Operasional Lapangan',
    gedung: 'Area Outdoor Yard / Site Barat',
    lantaiZona: 'Zona Ring 1 - Stasiun Kerja Site',
    pic: 'Rahmat Hidayat (Field Operations Spv)',
    kontak: 'Radio Ch. 04 / 0813-7788-3003',
    akses: 'Wajib APD Lengkap & ID Badge',
    kapasitas: 'Kapasitas 100 Unit Handheld / Rig Lapangan',
    status: 'Aktif / Siaga',
    deskripsi: 'Lokasi stasiun kerja operasional lapangan site utama untuk penyebaran unit radio HT dan terminal HHT aktif.',
    urutan: 5,
    isDefault: true,
  },
  {
    id: 'loc-ops-02',
    kode: 'LOK-OPS-02',
    nama: 'Operasional Lapangan - Pit & Workshop Luar',
    kategori: 'Operasional Lapangan',
    gedung: 'Area Tambang / Pabrik Sektor Selatan',
    lantaiZona: 'Posko Operasional Pit 2',
    pic: 'Bayu Pratama (Site Coordinator)',
    kontak: 'Radio Ch. 05 / 0812-9900-1122',
    akses: 'Wajib Izin Kerja K3 & ID Lapangan',
    kapasitas: '50 Unit HT & VMT Kendaraan',
    status: 'Aktif / Siaga',
    deskripsi: 'Titik operasional alat berat, pemasangan VMT di kabin excavator, dan radio rig di kendaraan inspeksi.',
    urutan: 6,
    isDefault: true,
  },
  {
    id: 'loc-sec-01',
    kode: 'LOK-SEC-01',
    nama: 'Pos Keamanan Utama (Main Security Gate)',
    kategori: 'Keamanan & Posko',
    gedung: 'Pos Penjagaan Pintu Gerbang Utama',
    lantaiZona: 'Lantai 1 - Command Center Posko',
    pic: 'Agus Subagio (Danru Regu Pengamanan)',
    kontak: 'Radio Ch. 01 / 0812-4455-6677',
    akses: 'Pengawasan 24 Jam CCTV',
    kapasitas: 'Kapasitas 30 Unit Radio HT Patroli',
    status: 'Siaga 24 Jam',
    deskripsi: 'Posko pusat pengendalian keamanan, pembagian radio HT regu patroli harian, dan pemantauan CCTV fasilitas.',
    urutan: 7,
    isDefault: true,
  },
  {
    id: 'loc-wks-01',
    kode: 'LOK-WKS-01',
    nama: 'Workshop & Lab Reparasi Teknis',
    kategori: 'Workshop & Servis',
    gedung: 'Gedung Teknik & Workshop',
    lantaiZona: 'Lantai 1 - Bench Reparasi & Tooling Lab',
    pic: 'Dedi Kurniawan (Lead Technician)',
    kontak: 'Ext. 301 / 0852-1122-3344',
    akses: 'Khusus Teknisi & Personel Bersertifikasi',
    kapasitas: '10 Meja Servis ESD-Safe & 80 Unit Servis',
    status: 'Aktif / Siaga',
    deskripsi: 'Laboratorium perbaikan komponen radio, penggantian modul baterai, tuning frekuensi HT/Rig, dan kalibrasi LCD HHT.',
    urutan: 8,
    isDefault: true,
  },
  {
    id: 'loc-mgt-01',
    kode: 'LOK-MGT-01',
    nama: 'Kantor Manajemen & Eksekutif HQ',
    kategori: 'Kantor & Manajemen',
    gedung: 'Gedung Kantor Pusat HQ',
    lantaiZona: 'Lantai 3 - Ruang Direksi & Administrasi',
    pic: 'Siti Rahma, S.E. (Sekretariat Admin HQ)',
    kontak: 'Ext. 105 / 0821-6677-8899',
    akses: 'Akses Bebas Staf Kantor',
    kapasitas: '30 Meja Kerja & Perangkat Kantor',
    status: 'Aktif / Siaga',
    deskripsi: 'Ruang kerja pimpinan, bagian administrasi persuratan, dan penanggung jawab perizinan peminjaman aset eksekutif.',
    urutan: 9,
    isDefault: true,
  },
  {
    id: 'loc-log-01',
    kode: 'LOK-LOG-01',
    nama: 'Divisi Logistik & Distribusi',
    kategori: 'Gudang & Logistik',
    gedung: 'Gedung Logistik Sentral',
    lantaiZona: 'Lantai 2 - Meja Administrasi Logistik',
    pic: 'Irfan Fauzi (Admin Inventaris)',
    kontak: 'Ext. 103 / 0813-5566-7788',
    akses: 'Akses Staf Logistik & Operasional',
    kapasitas: 'Arsip Fisik & 40 Unit Pengemasan',
    status: 'Aktif / Siaga',
    deskripsi: 'Unit pemrosesan surat jalan mutasi, penempelan label barcode QR code baru, dan pengepakan ekspedisi distribusi.',
    urutan: 10,
    isDefault: true,
  },
  {
    id: 'loc-qc-01',
    kode: 'LOK-QC-01',
    nama: 'Ruang Kalibrasi & QC Hardware',
    kategori: 'Quality Control',
    gedung: 'Gedung Teknik & Workshop',
    lantaiZona: 'Lantai 2 - Cleanroom QC & Kalibrasi',
    pic: 'Ir. Hendra Wijaya (QC Inspector)',
    kontak: 'Ext. 305 / 0819-2233-4455',
    akses: 'Ruang Steril ESD / Bebas Debu',
    kapasitas: '8 Stasiun Kalibrasi Frekuensi & Sinyal RF',
    status: 'Aktif / Siaga',
    deskripsi: 'Fasilitas uji daya pancar RF wattmeter, pengujian kepekaan receiver modul komunikasi, dan sertifikasi kelayakan.',
    urutan: 11,
    isDefault: true,
  },
  {
    id: 'loc-jty-01',
    kode: 'LOK-JTY-01',
    nama: 'Dermaga & Jetty Operasional (Port Area)',
    kategori: 'Operasional Lapangan',
    gedung: 'Area Pelabuhan & Terminal Jetty',
    lantaiZona: 'Zona Bongkar Muat Kapal & Dermaga 1-3',
    pic: 'Joko Susilo (Port Operations Spv)',
    kontak: 'Radio Ch. 08 / 0813-9988-7766',
    akses: 'Akses Wilayah Terbatas Kepelabuhanan',
    kapasitas: 'Kapasitas 40 Unit HT Marine & GPS Rig',
    status: 'Siaga 24 Jam',
    deskripsi: 'Area pelabuhan dermaga kapal logistik, koordinasi mooring master, dan operator crane kontainer pelabuhan.',
    urutan: 12,
    isDefault: true,
  },
  {
    id: 'loc-qrt-01',
    kode: 'LOK-QRT-01',
    nama: 'Area Karantina & Aset Rusak/Afkir',
    kategori: 'Karantina & Afkir',
    gedung: 'Gedung Logistik Sentral',
    lantaiZona: 'Lantai 1 - Ruang Terisolir Karantina',
    pic: 'Yanto Pramono (Petugas Karantina Aset)',
    kontak: 'Ext. 109 / 0857-4433-2211',
    akses: 'Akses Khusus Petugas Audit & Disposal',
    kapasitas: 'Kapasitas 75 Unit Rusak Berat / Menunggu Scrap',
    status: 'Kapasitas Penuh',
    deskripsi: 'Penampungan khusus barang dengan kondisi rusak total, terbakar, hilang fungsi, atau menunggu berita acara pemusnahan.',
    urutan: 13,
    isDefault: true,
  },
  {
    id: 'loc-veh-01',
    kode: 'LOK-VEH-01',
    nama: 'Unit Armada Mobile & Patroli Rescue',
    kategori: 'Transportasi & Armada',
    gedung: 'Pool Kendaraan & Garasi Operasional',
    lantaiZona: 'Zona Parkir Armada Khusus 01 s/d 06',
    pic: 'Surya Atmaja (Koordinator Armada Transport)',
    kontak: 'Radio Ch. 02 / 0812-3344-5566',
    akses: 'Akses Pengemudi & Teknisi Armada',
    kapasitas: '15 Kendaraan dengan Radio Rig & GPS Terpasang',
    status: 'Aktif / Siaga',
    deskripsi: 'Armada mobil patroli rescue, ambulance lapangan, dan bus antar-jemput yang dilengkapi unit komunikasi Rig tetap.',
    urutan: 14,
    isDefault: true,
  },
  {
    id: 'loc-utl-01',
    kode: 'LOK-UTL-01',
    nama: 'Ruang Panel Listrik & Fasilitas Utility',
    kategori: 'Pusat Data & Server',
    gedung: 'Gedung Powerhouse & Genset',
    lantaiZona: 'Lantai 1 - Power Distribution Unit (PDU)',
    pic: 'Mahmudin (Utility Electrical Spv)',
    kontak: 'Ext. 401 / 0811-7788-9900',
    akses: 'Area Bertegangan Tinggi (Khusus Teknisi)',
    kapasitas: 'Kapasitas 20 Unit Sensor & IoT Metering',
    status: 'Maintenance / Terbatas',
    deskripsi: 'Ruang distribusi catu daya utama, genset backup, baterai inverter, dan stasiun pengisian daya massal HT.',
    urutan: 15,
    isDefault: true,
  },
];

export function getCategoryBadgeTheme(category: string): {
  bgClass: string;
  textClass: string;
  borderClass: string;
  dotClass: string;
} {
  switch (category) {
    case 'Gudang & Logistik':
      return {
        bgClass: 'bg-emerald-50 dark:bg-emerald-950/40',
        textClass: 'text-emerald-700 dark:text-emerald-300',
        borderClass: 'border-emerald-200 dark:border-emerald-800',
        dotClass: 'bg-emerald-500',
      };
    case 'Pusat Data & Server':
      return {
        bgClass: 'bg-blue-50 dark:bg-blue-950/40',
        textClass: 'text-blue-700 dark:text-blue-300',
        borderClass: 'border-blue-200 dark:border-blue-800',
        dotClass: 'bg-blue-500',
      };
    case 'Operasional Lapangan':
      return {
        bgClass: 'bg-amber-50 dark:bg-amber-950/40',
        textClass: 'text-amber-700 dark:text-amber-300',
        borderClass: 'border-amber-200 dark:border-amber-800',
        dotClass: 'bg-amber-500',
      };
    case 'Keamanan & Posko':
      return {
        bgClass: 'bg-indigo-50 dark:bg-indigo-950/40',
        textClass: 'text-indigo-700 dark:text-indigo-300',
        borderClass: 'border-indigo-200 dark:border-indigo-800',
        dotClass: 'bg-indigo-500',
      };
    case 'Workshop & Servis':
      return {
        bgClass: 'bg-purple-50 dark:bg-purple-950/40',
        textClass: 'text-purple-700 dark:text-purple-300',
        borderClass: 'border-purple-200 dark:border-purple-800',
        dotClass: 'bg-purple-500',
      };
    case 'Kantor & Manajemen':
      return {
        bgClass: 'bg-sky-50 dark:bg-sky-950/40',
        textClass: 'text-sky-700 dark:text-sky-300',
        borderClass: 'border-sky-200 dark:border-sky-800',
        dotClass: 'bg-sky-500',
      };
    case 'Quality Control':
      return {
        bgClass: 'bg-teal-50 dark:bg-teal-950/40',
        textClass: 'text-teal-700 dark:text-teal-300',
        borderClass: 'border-teal-200 dark:border-teal-800',
        dotClass: 'bg-teal-500',
      };
    case 'Karantina & Afkir':
      return {
        bgClass: 'bg-rose-50 dark:bg-rose-950/40',
        textClass: 'text-rose-700 dark:text-rose-300',
        borderClass: 'border-rose-200 dark:border-rose-800',
        dotClass: 'bg-rose-500',
      };
    case 'Transportasi & Armada':
      return {
        bgClass: 'bg-orange-50 dark:bg-orange-950/40',
        textClass: 'text-orange-700 dark:text-orange-300',
        borderClass: 'border-orange-200 dark:border-orange-800',
        dotClass: 'bg-orange-500',
      };
    default:
      return {
        bgClass: 'bg-slate-100 dark:bg-slate-800',
        textClass: 'text-slate-700 dark:text-slate-300',
        borderClass: 'border-slate-200 dark:border-slate-700',
        dotClass: 'bg-slate-400',
      };
  }
}

export function exportLocationsToCSV(locations: LocationRecord[]): void {
  const headers = [
    'No',
    'Kode Lokasi',
    'Nama Lokasi Tujuan',
    'Kategori Lokasi',
    'Gedung / Fasilitas',
    'Lantai / Zona',
    'Penanggung Jawab (PIC)',
    'Kontak / Ekstensi',
    'Tingkat Keamanan / Akses',
    'Kapasitas Ruangan',
    'Status Kesiapan',
    'Deskripsi & Keterangan Fungsi',
  ];

  const escapeCSV = (val: string | number | undefined | null) => {
    if (val === undefined || val === null) return '""';
    const s = String(val).replace(/"/g, '""');
    return `"${s}"`;
  };

  const rows = locations.map((loc, idx) => [
    idx + 1,
    escapeCSV(loc.kode),
    escapeCSV(loc.nama),
    escapeCSV(loc.kategori),
    escapeCSV(loc.gedung),
    escapeCSV(loc.lantaiZona),
    escapeCSV(loc.pic),
    escapeCSV(loc.kontak),
    escapeCSV(loc.akses),
    escapeCSV(loc.kapasitas),
    escapeCSV(loc.status),
    escapeCSV(loc.deskripsi),
  ]);

  const csvContent =
    '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const now = new Date();
  const localDateSlug = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  a.download = `katalog_master_tabel_lokasi_tujuan_${localDateSlug}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
