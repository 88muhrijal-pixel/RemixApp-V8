import JSZip from 'jszip';
import QRCode from 'qrcode';
import type { InventoryItem } from '../types/inventory';

export type QrZipImageStyle = 'label' | 'qr-only';

export interface QrZipExportOptions {
  style?: QrZipImageStyle;
}

function sanitizeFilenamePart(raw: string, maxLen = 44): string {
  const cleaned = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, maxLen);
  return cleaned || 'asset';
}

function buildUniquePngFilename(
  item: InventoryItem,
  usedNames: Map<string, number>,
): string {
  const snPart = sanitizeFilenamePart(item.snBarang || item.id, 36);
  const namePart = sanitizeFilenamePart(item.namaBarang || 'Barang', 40);
  const baseName = `QR-${snPart}_${namePart}`;

  const count = usedNames.get(baseName) ?? 0;
  usedNames.set(baseName, count + 1);
  if (count === 0) {
    return `${baseName}.png`;
  }
  return `${baseName}_${count + 1}.png`;
}

function dataUrlToBase64(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Gagal mengonversi gambar QR ke format PNG.'));
        }
      },
      'image/png',
      1.0,
    );
  });
}

function drawTruncatedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}...`;
}

function wrapTwoLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['Aset Inventaris'];

  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        lines.push(drawTruncatedText(ctx, word, maxWidth));
        current = '';
      }
      if (lines.length === 2) break;
    }
  }

  if (current && lines.length < 2) {
    lines.push(current);
  } else if (current && lines.length === 2) {
    lines[1] = drawTruncatedText(ctx, `${lines[1]} ${current}`, maxWidth);
  }

  return lines.slice(0, 2);
}

async function renderLabelStickerPngBlob(item: InventoryItem): Promise<Blob> {
  const width = 720;
  const height = 920;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D tidak tersedia untuk merender label QR.');
  }

  // White card surface
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Outer dashed-style border frame for clean manual cutting
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  // Header band
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(18, 18, width - 36, 68);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('LABEL ASET INVENTARIS', 44, 52);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'right';
  ctx.fillText((item.tanggal || '').toUpperCase(), width - 44, 52);

  // Offscreen QR canvas
  const qrText = (item.qrcode || item.snBarang || item.id).trim();
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, qrText, {
    width: 500,
    margin: 2,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
    errorCorrectionLevel: 'M',
  });

  // Subtle QR container box
  const qrBoxSize = 516;
  const qrBoxX = (width - qrBoxSize) / 2;
  const qrBoxY = 112;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize);

  ctx.drawImage(qrCanvas, (width - 500) / 2, qrBoxY + 8, 500, 500);

  // Asset Name (up to 2 lines)
  const textMaxW = width - 88;
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 30px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const nameLines = wrapTwoLines(
    ctx,
    (item.namaBarang || 'ASET INVENTARIS').toUpperCase(),
    textMaxW,
  );
  let cursorY = 650;
  for (const line of nameLines) {
    ctx.fillText(line.toUpperCase(), width / 2, cursorY);
    cursorY += 36;
  }

  // Model / Type
  if (item.modelBarang) {
    ctx.fillStyle = '#475569';
    ctx.font = '500 20px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(
      drawTruncatedText(ctx, item.modelBarang.toUpperCase(), textMaxW),
      width / 2,
      cursorY + 2,
    );
    cursorY += 32;
  } else {
    cursorY += 8;
  }

  // Serial Number pill/box
  const snText = `SN: ${(item.snBarang || item.id).toUpperCase()}`;
  ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  const snDisplay = drawTruncatedText(ctx, snText, textMaxW - 36);
  const snWidth = Math.min(textMaxW, Math.max(240, ctx.measureText(snDisplay).width + 44));
  const snBoxX = (width - snWidth) / 2;
  const snBoxY = Math.min(cursorY + 6, 782);

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(snBoxX, snBoxY, snWidth, 44);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(snBoxX, snBoxY, snWidth, 44);

  ctx.fillStyle = '#0f172a';
  ctx.textBaseline = 'middle';
  ctx.fillText(snDisplay, width / 2, snBoxY + 22);

  // Footer with custodian & QR string
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(42, height - 74, width - 84, 1.5);

  ctx.fillStyle = '#475569';
  ctx.font = '500 17px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const holderLabel = `PENGGUNA: ${(item.pengguna || 'BELUM DITUGASKAN').toUpperCase()}`;
  ctx.fillText(drawTruncatedText(ctx, holderLabel, 340), 44, height - 46);

  ctx.fillStyle = '#64748b';
  ctx.font = '500 16px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(drawTruncatedText(ctx, qrText.toUpperCase(), 280), width - 44, height - 46);

  return canvasToPngBlob(canvas);
}

function triggerZipDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function yieldFrame(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

export async function exportQrCodesZipWithProgress(
  items: InventoryItem[],
  options: QrZipExportOptions = {},
  onProgress?: (percent: number) => void,
): Promise<{ fileCount: number; zipFilename: string }> {
  if (items.length === 0) {
    throw new Error('Tidak ada barang untuk dibuatkan arsip QR ZIP.');
  }

  const style: QrZipImageStyle = options.style ?? 'label';
  const zip = new JSZip();
  const usedNames = new Map<string, number>();

  onProgress?.(6);
  await yieldFrame();

  const total = items.length;
  for (let i = 0; i < total; i += 1) {
    const item = items[i];
    const filename = buildUniquePngFilename(item, usedNames);

    if (style === 'qr-only') {
      const qrText = (item.qrcode || item.snBarang || item.id).trim();
      const dataUrl = await QRCode.toDataURL(qrText, {
        width: 640,
        margin: 2,
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
        errorCorrectionLevel: 'M',
      });
      zip.file(filename, dataUrlToBase64(dataUrl), { base64: true });
    } else {
      const pngBlob = await renderLabelStickerPngBlob(item);
      zip.file(filename, pngBlob);
    }

    const pct = 10 + Math.round(((i + 1) / total) * 68);
    onProgress?.(pct);

    if ((i + 1) % 3 === 0 || i + 1 === total) {
      await yieldFrame();
    }
  }

  const zipBlob = await zip.generateAsync(
    {
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    },
    (metadata) => {
      const zipPct = 78 + Math.round((metadata.percent / 100) * 20);
      onProgress?.(Math.min(98, zipPct));
    },
  );

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const zipFilename =
    style === 'qr-only'
      ? `qr-code-murni-${today}.zip`
      : `label-qr-inventaris-${today}.zip`;

  triggerZipDownload(zipBlob, zipFilename);
  onProgress?.(100);
  await new Promise((resolve) => window.setTimeout(resolve, 260));

  return {
    fileCount: total,
    zipFilename,
  };
}
