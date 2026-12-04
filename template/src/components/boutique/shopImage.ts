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

/** Returns a file of 1 MB or less, ready to upload, or throws a ShopImagePrepareError. */
export async function prepareShopImage(file: File, opts: { transparent?: boolean } = {}): Promise<File> {
  const isImage = file.type ? file.type.startsWith('image/') : IMAGE_EXT.test(file.name || '');
  if (!isImage) throw new ShopImagePrepareError('notImage');
  const decoded = await decode(file);
  try {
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
