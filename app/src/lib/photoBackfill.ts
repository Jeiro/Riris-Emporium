// "Shrink old photos": re-encodes product photos uploaded before resizing
// existed, points each product at the new file, then deletes the original
// (which also removes its GPS metadata) once no product uses it any more.
// Pure logic; the storage and database calls are passed in.
import { isShrunkPath, shrunkFileName, type Shrinker } from './photoShrink.ts';
import { storagePathFromPublicUrl } from './productPayload.ts';

export type PhotoRow = { id: string; image: string | null; images?: string[] | null };
export type PlannedPhoto = { url: string; path: string; productIds: string[] };

export type BackfillDeps = {
  listRows(): Promise<PhotoRow[]>;
  download(path: string): Promise<Blob>;
  upload(path: string, blob: Blob, contentType: string): Promise<string>;
  updateRow(id: string, patch: Pick<PhotoRow, 'image' | 'images'>): Promise<void>;
  remove(path: string): Promise<void>;
  shrink: Shrinker;
};

export type BackfillResult = {
  shrunk: number;
  failed: { path: string; message: string }[];
  removed: number;
};

function photosOf(row: PhotoRow): string[] {
  return [row.image, ...(Array.isArray(row.images) ? row.images : [])].filter(
    (u): u is string => typeof u === 'string' && u.length > 0,
  );
}

export function planBackfill(rows: PhotoRow[]): PlannedPhoto[] {
  const byPath = new Map<string, PlannedPhoto>();
  for (const row of rows) {
    for (const url of photosOf(row)) {
      const path = storagePathFromPublicUrl(url);
      if (!path || isShrunkPath(path)) continue;
      const entry = byPath.get(path) ?? { url, path, productIds: [] };
      if (!entry.productIds.includes(row.id)) entry.productIds.push(row.id);
      byPath.set(path, entry);
    }
  }
  return [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path));
}

export function replaceUrl(row: PhotoRow, from: string, to: string): Pick<PhotoRow, 'image' | 'images'> {
  const patch: Pick<PhotoRow, 'image' | 'images'> = { image: row.image === from ? to : row.image };
  if (Array.isArray(row.images)) patch.images = row.images.map((u) => (u === from ? to : u));
  return patch;
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export async function runBackfill(
  deps: BackfillDeps,
  onProgress?: (done: number, total: number) => void,
): Promise<BackfillResult> {
  const rows = await deps.listRows();
  const byId = new Map(rows.map((r) => [r.id, r]));
  const plan = planBackfill(rows);
  const result: BackfillResult = { shrunk: 0, failed: [], removed: 0 };

  onProgress?.(0, plan.length);
  for (const [index, photo] of plan.entries()) {
    try {
      const original = await deps.download(photo.path);
      const { blob, ext } = await deps.shrink(original);
      // Old uploads are named "<timestamp>-<random>-<original>"; keep only the original part.
      const originalName = (photo.path.split('/').pop() ?? 'photo').replace(/^\d+-[a-z0-9]+-/, '');
      const newPath = shrunkFileName(originalName, ext);
      const newUrl = await deps.upload(newPath, blob, ext === 'webp' ? 'image/webp' : 'image/jpeg');
      for (const id of photo.productIds) {
        const row = byId.get(id);
        if (!row) continue;
        const patch = replaceUrl(row, photo.url, newUrl);
        await deps.updateRow(id, patch);
        // Keep the local copy current: a product can have several photos in this run.
        Object.assign(row, patch);
      }
      result.shrunk += 1;
    } catch (error) {
      result.failed.push({ path: photo.path, message: messageOf(error) });
      onProgress?.(index + 1, plan.length);
      continue;
    }
    // Delete the original straight away, so a run cut short leaves nothing behind,
    // but only if no product uses it now (read fresh: staff may be editing).
    try {
      const stillUsed = (await deps.listRows()).some((r) =>
        photosOf(r).some((u) => storagePathFromPublicUrl(u) === photo.path),
      );
      if (!stillUsed) {
        await deps.remove(photo.path);
        result.removed += 1;
      }
    } catch (error) {
      result.failed.push({ path: photo.path, message: `Could not delete the original: ${messageOf(error)}` });
    }
    onProgress?.(index + 1, plan.length);
  }
  return result;
}
