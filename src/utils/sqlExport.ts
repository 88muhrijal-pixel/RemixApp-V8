import {
  getDisplayKodeBarang,
  type InventoryItem,
  type InventoryCategoryRecord,
  type InventoryStatusRecord,
  type InventoryHistoryEntry,
} from '../types/inventory';
import { toTimestampMillis } from '../lib/firebase';

export function generateSqlBackupScript(
  items: InventoryItem[],
  categories: InventoryCategoryRecord[],
  statuses: InventoryStatusRecord[],
  history: InventoryHistoryEntry[] = [],
): string {
  const lines: string[] = [];
  lines.push('-- ========================================================');
  lines.push('-- INVENTA APP - RELATIONAL SQL DATABASE BACKUP DUMP');
  lines.push(`-- Generated at: ${new Date().toISOString()}`);
  lines.push('-- Compatible with PostgreSQL, MySQL, and SQLite');
  lines.push('-- ========================================================');
  lines.push('');

  // 1. Categories Table
  lines.push('-- Table structure for inventory_categories');
  lines.push('CREATE TABLE IF NOT EXISTS inventory_categories (');
  lines.push('  id VARCHAR(128) PRIMARY KEY,');
  lines.push('  slug VARCHAR(128) NOT NULL,');
  lines.push('  nama_kategori VARCHAR(255) NOT NULL,');
  lines.push('  kode_kategori VARCHAR(64),');
  lines.push('  warna VARCHAR(32),');
  lines.push('  ikon VARCHAR(64),');
  lines.push('  urutan INT DEFAULT 0');
  lines.push(');');
  lines.push('');

  if (categories.length > 0) {
    lines.push('-- Data for inventory_categories');
    for (const cat of categories) {
      const escId = escapeSql(cat.id);
      const escSlug = escapeSql(cat.slug);
      const escName = escapeSql(cat.namaKategori);
      const escCode = escapeSql(cat.kodeKategori);
      const escColor = escapeSql(cat.warna);
      const escIcon = escapeSql(cat.ikon);
      lines.push(
        `INSERT INTO inventory_categories (id, slug, nama_kategori, kode_kategori, warna, ikon, urutan) VALUES ('${escId}', '${escSlug}', '${escName}', '${escCode}', '${escColor}', '${escIcon}', ${
          cat.urutan || 0
        }) ON CONFLICT (id) DO NOTHING;`,
      );
    }
    lines.push('');
  }

  // 2. Statuses Table
  lines.push('-- Table structure for inventory_statuses');
  lines.push('CREATE TABLE IF NOT EXISTS inventory_statuses (');
  lines.push('  id VARCHAR(128) PRIMARY KEY,');
  lines.push('  nama_status VARCHAR(255) NOT NULL,');
  lines.push('  kode_status VARCHAR(64) NOT NULL,');
  lines.push('  warna VARCHAR(32),');
  lines.push('  ikon VARCHAR(64),');
  lines.push('  urutan INT DEFAULT 0,');
  lines.push('  aktif BOOLEAN DEFAULT TRUE');
  lines.push(');');
  lines.push('');

  if (statuses.length > 0) {
    lines.push('-- Data for inventory_statuses');
    for (const st of statuses) {
      const escId = escapeSql(st.id);
      const escName = escapeSql(st.namaStatus);
      const escCode = escapeSql(st.kodeStatus);
      const escColor = escapeSql(st.warna);
      const escIcon = escapeSql(st.ikon);
      lines.push(
        `INSERT INTO inventory_statuses (id, nama_status, kode_status, warna, ikon, urutan, aktif) VALUES ('${escId}', '${escName}', '${escCode}', '${escColor}', '${escIcon}', ${
          st.urutan || 0
        }, ${st.aktif !== false ? 'TRUE' : 'FALSE'}) ON CONFLICT (id) DO NOTHING;`,
      );
    }
    lines.push('');
  }

  // 3. Inventory Items Table
  lines.push('-- Table structure for inventory_items');
  lines.push('CREATE TABLE IF NOT EXISTS inventory_items (');
  lines.push('  id VARCHAR(128) PRIMARY KEY,');
  lines.push('  kode_barang VARCHAR(128),');
  lines.push('  nama_barang VARCHAR(255) NOT NULL,');
  lines.push('  model_barang VARCHAR(255),');
  lines.push('  sn_barang VARCHAR(255),');
  lines.push('  pengguna VARCHAR(255),');
  lines.push('  tanggal VARCHAR(64),');
  lines.push('  status_barang VARCHAR(128),');
  lines.push('  keterangan TEXT,');
  lines.push('  sn_pengganti VARCHAR(255),');
  lines.push('  qrcode TEXT,');
  lines.push('  owner_id VARCHAR(128)');
  lines.push(');');
  lines.push('');

  if (items.length > 0) {
    lines.push('-- Data for inventory_items');
    for (const item of items) {
      const escId = escapeSql(item.id);
      const escCode = escapeSql(getDisplayKodeBarang(item));
      const escName = escapeSql(item.namaBarang);
      const escModel = escapeSql(item.modelBarang);
      const escSn = escapeSql(item.snBarang);
      const escUser = escapeSql(item.pengguna);
      const escDate = escapeSql(item.tanggal);
      const escStatus = escapeSql(item.statusBarang);
      const escDesc = escapeSql(item.keterangan);
      const escSnPengganti = escapeSql(item.snPengganti);
      const escQr = escapeSql(item.qrcode);
      const escOwner = escapeSql(item.ownerId);
      lines.push(
        `INSERT INTO inventory_items (id, kode_barang, nama_barang, model_barang, sn_barang, pengguna, tanggal, status_barang, keterangan, sn_pengganti, qrcode, owner_id) VALUES ('${escId}', '${escCode}', '${escName}', '${escModel}', '${escSn}', '${escUser}', '${escDate}', '${escStatus}', '${escDesc}', '${escSnPengganti}', '${escQr}', '${escOwner}') ON CONFLICT (id) DO NOTHING;`,
      );
    }
    lines.push('');
  }

  // 4. History Table
  if (history.length > 0) {
    lines.push('-- Table structure for inventory_history');
    lines.push('CREATE TABLE IF NOT EXISTS inventory_history (');
    lines.push('  id VARCHAR(128) PRIMARY KEY,');
    lines.push('  item_id VARCHAR(128),');
    lines.push('  field_changed VARCHAR(64),');
    lines.push('  changed_by VARCHAR(255),');
    lines.push('  change_summary TEXT,');
    lines.push('  timestamp BIGINT');
    lines.push(');');
    lines.push('');
    lines.push('-- Data for inventory_history');
    for (const h of history) {
      const escId = escapeSql(h.id);
      const escItemId = escapeSql(h.itemId);
      const escField = escapeSql(h.fieldChanged);
      const escActor = escapeSql(h.changedBy);
      const escSummary = escapeSql(h.changeSummary || h.fieldChanged);
      const ts = toTimestampMillis(h.createdAt);
      lines.push(
        `INSERT INTO inventory_history (id, item_id, field_changed, changed_by, change_summary, timestamp) VALUES ('${escId}', '${escItemId}', '${escField}', '${escActor}', '${escSummary}', ${ts}) ON CONFLICT (id) DO NOTHING;`,
      );
    }
  }

  return lines.join('\n');
}

function escapeSql(str?: string | null): string {
  if (!str) return '';
  return String(str).replace(/'/g, "''").replace(/;/g, '');
}

export function downloadSqlBackupFile(
  sqlContent: string,
  customName?: string,
): string {
  const dateStr = new Date().toISOString().slice(0, 10);
  const fileName = customName || `inventa-database-dump-${dateStr}.sql`;
  const blob = new Blob([sqlContent], { type: 'application/sql;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', fileName);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return fileName;
}
