/**
 * Boutique pictures, prepared in the browser before upload.
 *
 * The server takes JPEG, PNG or WebP up to 1 MB. A picture that already fits (right format,
 * 1 MB or less, 2000 px or less) is sent as it is; any other one is redrawn at most 1800 px on
 * its long side and saved as JPEG (WebP for a logo, which keeps transparency), stepping the
 * quality, then the size, down until it is 1 MB or less.
 */

export const SHOP_IMAGE_MAX_BYTES = 1024 * 1024;
const KEEP_UP_TO_PX = 2000;
const TARGET_PX = 1800;
const QUALITIES = [0.88, 0.82, 0.75, 0.68, 0.6, 0.52];
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif|tiff?)$/i;

export type ShopImageError = 'notImage' | 'unreadable' | 'tooLarge';

export class ShopImagePrepareError extends Error {
  constructor(public readonly key: ShopImageError) {
    super(key);
    this.name = 'ShopImagePrepareError';
  }
}

async function decode(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; release: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file);
      return { source: bmp, width: bmp.width, height: bmp.height, release: () => bmp.close() };
    } catch { /* fall back to <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('decode'));
      el.src = url;
    });
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new ShopImagePrepareError('unreadable');
  }
}

const toBlob = (canvas: HTMLCanvasElement, type: string, q: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), type, q));

/**
 * Logos: crop the empty white (or transparent) margin around the mark, keeping a thin border,
 * so every brand's logo fills its tile the same way. Returns null when there is nothing to crop.
 */
function trimmedLogo(source: CanvasImageSource, width: number, height: number): HTMLCanvasElement | null {
  const scan = document.createElement('canvas');
  scan.width = width;
  scan.height = height;
  const sctx = scan.getContext('2d', { willReadFrequently: true });
  if (!sctx) return null;
  sctx.drawImage(source, 0, 0);
  const { data } = sctx.getImageData(0, 0, width, height);
  let top = height, left = width, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const ink = data[i + 3] > 24 && (data[i] < 236 || data[i + 1] < 236 || data[i + 2] < 236);
      if (ink) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  if (right < 0) return null;
  const pad = Math.round(Math.max(right - left, bottom - top) * 0.04);
  left = Math.max(0, left - pad); top = Math.max(0, top - pad);
  right = Math.min(width - 1, right + pad); bottom = Math.min(height - 1, bottom + pad);
  const w = right - left + 1, h = bottom - top + 1;
  if (w >= width * 0.97 && h >= height * 0.97) return null;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  out.getContext('2d')?.drawImage(scan, left, top, w, h, 0, 0, w, h);
  return out;
}

/** Returns a file of 1 MB or less, ready to upload, or throws a ShopImagePrepareError. */
export async function prepareShopImage(file: File, opts: { transparent?: boolean; trim?: boolean } = {}): Promise<File> {
  const isImage = file.type ? file.type.startsWith('image/') : IMAGE_EXT.test(file.name || '');
  if (!isImage) throw new ShopImagePrepareError('notImage');
  let decoded = await decode(file);
  try {
    if (opts.trim && decoded.width && decoded.height && Math.max(decoded.width, decoded.height) <= 4000) {
      const cropped = trimmedLogo(decoded.source, decoded.width, decoded.height);
      if (cropped) {
        const png = await toBlob(cropped, 'image/png', 1);
        if (png && png.size <= SHOP_IMAGE_MAX_BYTES && Math.max(cropped.width, cropped.height) <= KEEP_UP_TO_PX) {
          return new File([png], `${(file.name || 'logo').replace(/\.[^.]+$/, '') || 'logo'}.png`, { type: 'image/png', lastModified: Date.now() });
        }
        if (png) { decoded.release(); decoded = await decode(png); file = new File([png], 'logo.png', { type: 'image/png' }); }
      }
    }
    const { width, height } = decoded;
    if (!width || !height) throw new ShopImagePrepareError('unreadable');
    if (ACCEPTED.includes(file.type) && file.size <= SHOP_IMAGE_MAX_BYTES && Math.max(width, height) <= KEEP_UP_TO_PX) {
      return file;
    }
    const base = (file.name || 'picture').replace(/\.[^.]+$/, '') || 'picture';
    let scale = Math.min(1, TARGET_PX / Math.max(width, height));
    for (let attempt = 0; attempt < 5; attempt++) {
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new ShopImagePrepareError('unreadable');
      if (!opts.transparent) {
        ctx.fillStyle = '#ffffff'; // JPEG has no transparency
        ctx.fillRect(0, 0, w, h);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(decoded.source, 0, 0, w, h);
      for (const q of QUALITIES) {
        let blob = opts.transparent ? await toBlob(canvas, 'image/webp', q) : null;
        let type = 'image/webp', ext = 'webp';
        if (!blob || blob.type !== 'image/webp') {
          if (opts.transparent) { // this browser cannot write WebP: JPEG on white
            ctx.globalCompositeOperation = 'destination-over';
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.globalCompositeOperation = 'source-over';
          }
          blob = await toBlob(canvas, 'image/jpeg', q);
          type = 'image/jpeg'; ext = 'jpg';
        }
        if (blob && blob.size > 0 && blob.size <= SHOP_IMAGE_MAX_BYTES) {
          return new File([blob], `${base}.${ext}`, { type, lastModified: Date.now() });
        }
      }
      scale *= 0.75;
    }
    throw new ShopImagePrepareError('tooLarge');
  } finally {
    decoded.release();
  }
}
