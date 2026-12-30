import { supabase } from '../lib/supabase';
import { assertStoreWritable } from '../lib/previewWrites';
import { uploadPhoto } from '../lib/photoShrink';

export const imageService = {
  // Resizes the photo to 1600px WebP in the browser, then uploads it.
  uploadProductImage: async (file: File) => {
    assertStoreWritable();
    return uploadPhoto(supabase.storage.from('product-images'), file);
  },
};
