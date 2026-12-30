// Product photo gallery rules shared by the staff forms and the product service.
// The first photo is the cover (stored in products.image as well as products.images).

const PRODUCT_IMAGES = '/storage/v1/object/public/product-images/';
// Storage path of a photo in our product-images bucket, or null for anything else.
export function storagePathFromPublicUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.endsWith('.supabase.co') || !parsed.pathname.startsWith(PRODUCT_IMAGES)) return null;
    const path = decodeURIComponent(parsed.pathname.slice(PRODUCT_IMAGES.length));
    return path && !path.split('/').includes('..') ? path : null;
  } catch { return null; }
}

export const MAX_PHOTOS = 8;
const LIMIT_MESSAGE = `Up to ${MAX_PHOTOS} photos per product. The extra photos were not added.`;

export function addPhotos(current: string[], added: string[]): { photos: string[]; message: string } {
  const photos = [...current, ...added];
  if (photos.length <= MAX_PHOTOS) return { photos, message: '' };
  return { photos: photos.slice(0, MAX_PHOTOS), message: LIMIT_MESSAGE };
}

export function makeCover(photos: string[], index: number): string[] {
  if (index <= 0 || index >= photos.length) return photos;
  return [photos[index], ...photos.slice(0, index), ...photos.slice(index + 1)];
}

export function removePhoto(photos: string[], index: number): string[] {
  return photos.filter((_, i) => i !== index);
}

// Every photo a product row shows, cover first, each once.
export function productPhotoUrls(row: { image?: string | null; images?: string[] | null }): string[] {
  const all = [...(row.image ? [row.image] : []), ...(Array.isArray(row.images) ? row.images : [])];
  return [...new Set(all.filter(url => typeof url === 'string' && url.length > 0))];
}

// Storage paths that can be removed after a product is deleted: our own photos that no
// other product still shows. When a check fails the photo is kept (an unused file is
// harmless; a missing photo on another product is not).
export async function unusedPhotoPaths(urls: string[], stillUsed: (url: string) => Promise<boolean>): Promise<string[]> {
  const paths: string[] = [];
  for (const url of urls) {
    const path = storagePathFromPublicUrl(url);
    if (!path) continue;
    try { if (!(await stillUsed(url))) paths.push(path); } catch { /* keep it */ }
  }
  return paths;
}
