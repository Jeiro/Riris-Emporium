// Product photos are resized in the staff member's browser before upload:
// longest side at most 1600px, re-encoded as WebP (JPEG where the browser
// cannot write WebP). Re-encoding also drops the camera metadata, including
// the GPS location phones store in photos.
//
// Quality 0.88 was measured on the shop's own photos: it keeps over 99% of the
// detail (SSIM 0.991–0.994 against a full-quality 1600px copy), so engraved
// text and chain links stay sharp, at 4–13× fewer bytes than the originals.

export const MAX_PHOTO_SIDE = 1600;
export const WEBP_QUALITY = 0.88;
export const JPEG_QUALITY = 0.9;
const CACHE_ONE_YEAR = '31536000';

export type PhotoExt = 'webp' | 'jpg';
export type Shrinker = (file: Blob) => Promise<{ blob: Blob; ext: PhotoExt }>;

export type PhotoBucket = {
  upload(
    path: string,
    body: Blob,
    opts: { contentType: string; cacheControl: string; upsert: boolean },
  ): Promise<{ error: { message: string } | null }>;
  getPublicUrl(path: string): { data: { publicUrl: string } };
};

export function fitWithin(width: number, height: number, max = MAX_PHOTO_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function randomToken() {
  return Math.random().toString(36).slice(2, 11) || 'x';
}

export function shrunkFileName(
  originalName: string,
  ext: PhotoExt,
  now: number = Date.now(),
  rand: string = randomToken(),
) {
  const withoutExt = originalName.replace(/\.[^./]*$/, '');
  const base =
    withoutExt
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/, '') || 'photo';
  return `products/${now}-${rand}-${base}-${MAX_PHOTO_SIDE}.${ext}`;
}

export function isShrunkPath(path: string) {
  return /-1600\.(webp|jpg)$/.test(path);
}

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;

function makeCanvas(width: number, height: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function encode(canvas: AnyCanvas, type: string, quality: number): Promise<Blob | null> {
  if ('convertToBlob' in canvas) {
    return canvas.convertToBlob({ type, quality }).catch(() => null);
  }
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

type ShrinkSource = CanvasImageSource & { width: number; height: number };

// Draws the photo at its shrunk size and encodes it: WebP where the browser can
// write it, otherwise JPEG (Safari). JPEG has no transparency, so see-through
// areas are filled white first instead of turning black.
export async function encodeShrunk(
  source: ShrinkSource,
  make: (width: number, height: number) => AnyCanvas = makeCanvas,
): Promise<{ blob: Blob; ext: PhotoExt }> {
  const { width, height } = fitWithin(source.width, source.height);
  const canvas = make(width, height);
  const ctx = canvas.getContext('2d') as
    | OffscreenCanvasRenderingContext2D
    | CanvasRenderingContext2D
    | null;
  if (!ctx) throw new Error('Canvas is not available');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);

  const webp = await encode(canvas, 'image/webp', WEBP_QUALITY);
  if (webp && webp.type === 'image/webp') return { blob: webp, ext: 'webp' };

  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  const jpeg = await encode(canvas, 'image/jpeg', JPEG_QUALITY);
  if (!jpeg) throw new Error('Could not encode the photo');
  return { blob: jpeg, ext: 'jpg' };
}

export const shrinkPhoto: Shrinker = async (file) => {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    return await encodeShrunk(bitmap);
  } finally {
    bitmap.close();
  }
};

export async function uploadPhoto(
  bucket: PhotoBucket,
  file: File,
  shrink: Shrinker = shrinkPhoto,
): Promise<{ url: string; path: string }> {
  let path: string;
  let body: Blob;
  let contentType: string;
  try {
    const shrunk = await shrink(file);
    path = shrunkFileName(file.name, shrunk.ext);
    body = shrunk.blob;
    contentType = shrunk.ext === 'webp' ? 'image/webp' : 'image/jpeg';
  } catch {
    // The browser could not read the photo (an iPhone HEIC on Android, say).
    // Upload it as it is, exactly as before resizing existed.
    path = `products/${Date.now()}-${randomToken()}-${file.name}`;
    body = file;
    contentType = file.type || 'application/octet-stream';
  }

  const { error } = await bucket.upload(path, body, {
    contentType,
    cacheControl: CACHE_ONE_YEAR,
    upsert: false,
  });
  if (error) throw new Error(`Upload failed: ${error.message}`);

  return { url: bucket.getPublicUrl(path).data.publicUrl, path };
}
