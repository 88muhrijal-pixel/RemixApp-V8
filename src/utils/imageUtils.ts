import laptopImg from '../assets/images/asset_laptop_pro_1794536153182.jpg';
import monitorImg from '../assets/images/asset_monitor_studio_1794536153373.jpg';
import cameraImg from '../assets/images/asset_camera_gear_1794536152760.jpg';
import routerImg from '../assets/images/asset_network_router_1794536153358.jpg';
import { FIELD_LIMITS } from '../types/inventory';

export interface PresetAssetImage {
  id: string;
  label: string;
  src: string;
}

export const PRESET_ASSET_IMAGES: PresetAssetImage[] = [
  { id: 'laptop', label: 'Laptop Kerja', src: laptopImg },
  { id: 'monitor', label: 'Monitor Studio', src: monitorImg },
  { id: 'camera', label: 'Kamera Mirrorless', src: cameraImg },
  { id: 'router', label: 'Perangkat Jaringan', src: routerImg },
];

export function getItemImages(
  item?: { gambar?: string; gambarList?: string[] } | null,
): string[] {
  if (!item) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  if (Array.isArray(item.gambarList)) {
    for (const raw of item.gambarList) {
      const clean = typeof raw === 'string' ? raw.trim() : '';
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        result.push(clean);
        if (result.length >= FIELD_LIMITS.maxImagesPerItem) {
          return result;
        }
      }
    }
  }

  const primary = typeof item.gambar === 'string' ? item.gambar.trim() : '';
  if (primary && !seen.has(primary)) {
    result.unshift(primary);
  }

  return result.slice(0, FIELD_LIMITS.maxImagesPerItem);
}

export const MAX_UPLOAD_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

export interface ImageCompressionOptions {
  /** Target ceiling for the resulting Data URL string length (defaults to multi-image safe budget). */
  maxDataUrlChars?: number;
  /** Maximum binary byte size ceiling (defaults to 2 MB). */
  maxBytes?: number;
  /** Initial maximum pixel dimension before progressive step-down. */
  initialMaxDim?: number;
}

function getDataUrlDecodedBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(commaIdx + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

async function loadImageElementFromBlob(file: File | Blob): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Format gambar tidak dapat diproses.'));
      el.src = objectUrl;
    });
  } catch {
    const fallbackDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Gagal membaca file gambar.'));
        }
      };
      reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      reader.readAsDataURL(file);
    });
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Format gambar tidak dapat diproses.'));
      el.src = fallbackDataUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function renderResizedDataUrl(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  mime: 'image/jpeg' | 'image/png' | 'image/webp',
  quality?: number,
  crop?: { sx: number; sy: number; sw: number; sh: number },
): string {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, targetW);
  canvas.height = Math.max(1, targetH);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas tidak tersedia untuk memproses gambar.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (crop) {
    ctx.drawImage(
      img,
      crop.sx,
      crop.sy,
      crop.sw,
      crop.sh,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  } else {
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  }
  return quality !== undefined ? canvas.toDataURL(mime, quality) : canvas.toDataURL(mime);
}

/**
 * Automatically resizes and compresses any uploaded image file so that its size
 * is strictly <= 2 MB (and fits within the caller's target Data URL budget).
 */
export async function compressImageToDataUrl(
  file: File | Blob,
  options: ImageCompressionOptions = {},
): Promise<string> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('File yang dipilih harus berupa gambar (JPG, PNG, atau WebP).');
  }

  const maxBytes = Math.min(options.maxBytes ?? MAX_UPLOAD_IMAGE_BYTES, MAX_UPLOAD_IMAGE_BYTES);
  const targetChars = Math.min(
    options.maxDataUrlChars ?? 140000,
    Math.floor((maxBytes * 4) / 3) + 64,
  );
  const initialMaxDim = options.initialMaxDim ?? 960;

  const img = await loadImageElementFromBlob(file);
  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);
  const maxSrcSide = Math.max(srcW, srcH);

  const dimSteps = Array.from(
    new Set(
      [
        Math.min(maxSrcSide, initialMaxDim),
        Math.min(maxSrcSide, 960),
        Math.min(maxSrcSide, 760),
        Math.min(maxSrcSide, 600),
        Math.min(maxSrcSide, 480),
        Math.min(maxSrcSide, 360),
        Math.min(maxSrcSide, 260),
      ].filter((d) => d > 0),
    ),
  ).sort((a, b) => b - a);

  const qualitySteps = [0.86, 0.76, 0.66, 0.56, 0.44, 0.34];
  let bestOutput = '';

  for (const maxDim of dimSteps) {
    let width = srcW;
    let height = srcH;
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.max(1, Math.round((height / width) * maxDim));
        width = maxDim;
      } else {
        width = Math.max(1, Math.round((width / height) * maxDim));
        height = maxDim;
      }
    }

    for (const quality of qualitySteps) {
      const output = renderResizedDataUrl(img, width, height, 'image/jpeg', quality);
      bestOutput = output;
      if (output.length <= targetChars && getDataUrlDecodedBytes(output) <= maxBytes) {
        return output;
      }
    }
  }

  if (
    bestOutput &&
    bestOutput.length <= Math.max(targetChars, FIELD_LIMITS.gambarMax) &&
    getDataUrlDecodedBytes(bestOutput) <= maxBytes
  ) {
    return bestOutput;
  }

  throw new Error('Ukuran gambar terlalu besar setelah diubah ukuran. Gunakan gambar lain.');
}

export async function compressAvatarToDataUrl(file: File | Blob): Promise<string> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('File foto profil harus berupa gambar (JPG, PNG, atau WebP).');
  }

  const img = await loadImageElementFromBlob(file);
  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);
  const cropSize = Math.min(srcW, srcH);
  const offsetX = Math.max(0, Math.floor((srcW - cropSize) / 2));
  const offsetY = Math.max(0, Math.floor((srcH - cropSize) / 2));

  const dimSteps = Array.from(
    new Set([Math.min(420, cropSize), Math.min(360, cropSize), Math.min(280, cropSize), Math.min(200, cropSize)]),
  ).sort((a, b) => b - a);
  const qualitySteps = [0.84, 0.74, 0.62, 0.5, 0.38];

  let bestOutput = '';
  for (const targetDim of dimSteps) {
    for (const quality of qualitySteps) {
      const output = renderResizedDataUrl(img, targetDim, targetDim, 'image/jpeg', quality, {
        sx: offsetX,
        sy: offsetY,
        sw: cropSize,
        sh: cropSize,
      });
      bestOutput = output;
      if (
        output.length <= 120000 &&
        output.length <= FIELD_LIMITS.userPhotoMax &&
        getDataUrlDecodedBytes(output) <= MAX_UPLOAD_IMAGE_BYTES
      ) {
        return output;
      }
    }
  }

  if (
    bestOutput &&
    bestOutput.length <= FIELD_LIMITS.userPhotoMax &&
    getDataUrlDecodedBytes(bestOutput) <= MAX_UPLOAD_IMAGE_BYTES
  ) {
    return bestOutput;
  }

  throw new Error('Ukuran foto profil masih terlalu besar. Pilih gambar lain yang lebih ringan.');
}

export async function compressLogoToDataUrl(
  file: File | Blob,
  maxDataUrlChars = 320000,
): Promise<string> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('File logo harus berupa gambar (PNG, JPG, WebP, atau SVG).');
  }

  const maxBytes = MAX_UPLOAD_IMAGE_BYTES;
  const targetChars = Math.min(maxDataUrlChars, Math.floor((maxBytes * 4) / 3) + 64);

  const img = await loadImageElementFromBlob(file);
  const srcW = Math.max(1, img.naturalWidth || img.width || 320);
  const srcH = Math.max(1, img.naturalHeight || img.height || 320);
  const maxSrcSide = Math.max(srcW, srcH);

  const dimSteps = Array.from(
    new Set([
      Math.min(maxSrcSide, 420),
      Math.min(maxSrcSide, 300),
      Math.min(maxSrcSide, 220),
      Math.min(maxSrcSide, 160),
      Math.min(maxSrcSide, 120),
    ]),
  ).sort((a, b) => b - a);

  let bestOutput = '';

  const tryFit = (
    maxSide: number,
    mime: 'image/png' | 'image/webp' | 'image/jpeg',
    quality?: number,
  ): string | null => {
    const scale = Math.min(1, maxSide / maxSrcSide);
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));
    const output = renderResizedDataUrl(img, width, height, mime, quality);
    bestOutput = output;
    if (output.length <= targetChars && getDataUrlDecodedBytes(output) <= maxBytes) {
      return output;
    }
    return null;
  };

  for (const dim of dimSteps.slice(0, 3)) {
    const pngAttempt = tryFit(dim, 'image/png');
    if (pngAttempt) return pngAttempt;
  }

  for (const dim of dimSteps) {
    for (const q of [0.88, 0.76, 0.62]) {
      const webpAttempt = tryFit(dim, 'image/webp', q);
      if (webpAttempt) return webpAttempt;
    }
  }

  for (const dim of dimSteps) {
    for (const q of [0.84, 0.72, 0.58, 0.44]) {
      const jpgAttempt = tryFit(dim, 'image/jpeg', q);
      if (jpgAttempt) return jpgAttempt;
    }
  }

  if (bestOutput && bestOutput.length <= targetChars && getDataUrlDecodedBytes(bestOutput) <= maxBytes) {
    return bestOutput;
  }

  throw new Error('Ukuran logo melebihi batas maksimal setelah diubah ukuran. Gunakan file gambar lain.');
}

export async function loadPresetImageAsDataUrl(assetUrl: string): Promise<string> {
  try {
    const response = await fetch(assetUrl);
    if (!response.ok) return assetUrl;
    const blob = await response.blob();
    return await compressImageToDataUrl(blob);
  } catch {
    return assetUrl;
  }
}


