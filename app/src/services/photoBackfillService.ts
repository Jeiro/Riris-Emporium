import { supabase } from '../lib/supabase';
import { shrinkPhoto } from '../lib/photoShrink';
import type { BackfillDeps, PhotoRow } from '../lib/photoBackfill';

// The live storage and database calls behind "Shrink old photos".
const BUCKET = 'product-images';
export const liveBackfillDeps: BackfillDeps = {
  listRows: async () => {
    const { data, error } = await supabase.from('products').select('*');
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: Record<string, unknown>) => {
      const row: PhotoRow = { id: String(r.id), image: (r.image as string | null) ?? null };
      if ('images' in r) row.images = (r.images as string[] | null) ?? null;
      return row;
    });
  },
  download: async (path) => {
    const { data, error } = await supabase.storage.from(BUCKET).download(path);
    if (error || !data) throw new Error(error?.message ?? 'Download failed');
    return data;
  },
  upload: async (path, blob, contentType) => {
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, blob, { contentType, cacheControl: '31536000', upsert: false });
    if (error) throw new Error(`Upload failed: ${error.message}`);
    return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  },
  updateRow: async (id, patch) => {
    const { data, error } = await supabase.from('products').update(patch).eq('id', id).select('id');
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error('The product was not updated (no permission?)');
  },
  remove: async (path) => {
    const { data, error } = await supabase.storage.from(BUCKET).remove([path]);
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error('Not deleted (no permission?)');
  },
  shrink: shrinkPhoto,
};
