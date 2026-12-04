import type { Timestamp } from 'firebase/firestore';

export type NotifikasiTipe =
  | 'penambahan_barang'
  | 'perubahan_status'
  | 'peringatan'
  | 'info';

export type NotifikasiLevel = 'info' | 'penting' | 'kritis';

export interface NotifikasiItem {
  id: string;
  tipe: NotifikasiTipe;
  judul: string;
  pesan: string;
  level: NotifikasiLevel;
  itemId: string;
  namaBarang: string;
  kodeBarang?: string;
  snBarang: string;
  kategori?: string;
  statusSebelum?: string;
  statusSesudah?: string;
  isPenting: boolean;
  dibuatOleh: string;
  dibuatOlehEmail?: string;
  dibuatOlehUid?: string;
  dibaca: boolean;
  dibacaAt?: string;
  dibacaOleh?: string;
  tanggal: string; // YYYY-MM-DD
  jam: string; // HH:mm
  createdAt?: Timestamp | null;
}

export type NotifikasiFilter = 'semua' | 'penambahan' | 'status_penting' | 'belum_dibaca';
