import { Image as ImageIcon, Loader2, Plus, Star, Trash2 } from 'lucide-react';
import { imageService } from '../../services/imageService';
import { MAX_PHOTOS, addPhotos, makeCover, removePhoto } from '../../lib/productGallery';

const MAX_BYTES = 5 * 1024 * 1024;

// Staff photo grid for the add/edit product forms. The first photo is the cover.
export function PhotoGallery({ photos, setPhotos, onError, uploading, setUploading }: {
  photos: string[];
  setPhotos: (update: (previous: string[]) => string[]) => void;
  onError: (message: string | null) => void;
  uploading: boolean;
  setUploading: (uploading: boolean) => void;
}) {

  const upload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (picked.length === 0) return;
    onError(null);
    const bad = picked.find(file => !file.type.startsWith('image/')) ?? picked.find(file => file.size > MAX_BYTES);
    if (bad) { onError(bad.type.startsWith('image/') ? `${bad.name} is larger than 5 MB.` : `${bad.name} is not an image.`); return; }
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) { onError(`Up to ${MAX_PHOTOS} photos per product. Remove one to add another.`); return; }
    const files = picked.slice(0, room);
    setUploading(true);
    try {
      const urls = await Promise.all(files.map(async file => (await imageService.uploadProductImage(file)).url));
      let message = '';
      setPhotos(previous => { const next = addPhotos(previous, urls); message = next.message; return next.photos; });
      if (picked.length > files.length || message) onError(`Up to ${MAX_PHOTOS} photos per product. The extra photos were not added.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-[#E8DFD0] p-8 shadow-sm">
      <div className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 rounded-xl bg-[#8B5A2B]/10 flex items-center justify-center text-[#8B5A2B]">
          <ImageIcon size={20} />
        </div>
        <h2 className="text-xl font-bold text-[#5D3A1A]" style={{ fontFamily: 'Playfair Display, serif' }}>Media Gallery</h2>
        <span className="ml-auto text-xs text-[#A67B5B]">{photos.length} / {MAX_PHOTOS}</span>
      </div>

      <ul className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {photos.map((url, index) => (
          <li key={url} className="relative aspect-square group rounded-2xl overflow-hidden border border-[#E8DFD0]">
            <img src={url} alt={index === 0 ? 'Cover photo' : `Photo ${index + 1}`} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity flex items-center justify-center gap-2">
              {index > 0 && (
                <button
                  type="button"
                  onClick={() => setPhotos(previous => makeCover(previous, previous.indexOf(url)))}
                  aria-label={`Make photo ${index + 1} the cover`}
                  title="Make cover"
                  className="w-8 h-8 bg-white text-[#8B5A2B] rounded-lg flex items-center justify-center hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white transition-transform"
                >
                  <Star size={16} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setPhotos(previous => removePhoto(previous, previous.indexOf(url)))}
                aria-label={`Remove photo ${index + 1}`}
                title="Remove"
                className="w-8 h-8 bg-red-500 text-white rounded-lg flex items-center justify-center hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white transition-transform"
              >
                <Trash2 size={16} />
              </button>
            </div>
            {index === 0 && (
              <div className="absolute top-2 left-2 bg-[#8B5A2B] text-white text-[8px] font-bold px-2 py-0.5 rounded shadow-lg uppercase tracking-tighter">Cover</div>
            )}
          </li>
        ))}

        {photos.length < MAX_PHOTOS && (
          <li>
            <label className="aspect-square flex flex-col items-center justify-center border-2 border-dashed border-[#D4C4A8] rounded-2xl hover:bg-[#FAF7F2] hover:border-[#8B5A2B] focus-within:border-[#8B5A2B] focus-within:bg-[#FAF7F2] cursor-pointer transition-all">
              <input type="file" multiple accept="image/*" onChange={event => void upload(event)} disabled={uploading} className="sr-only" />
              <div className="p-3 rounded-full bg-[#FAF7F2] text-[#A67B5B] mb-2">
                {uploading ? <Loader2 size={24} className="animate-spin text-[#8B5A2B]" /> : <Plus size={24} />}
              </div>
              <span className="text-[10px] font-bold text-[#A67B5B] uppercase tracking-widest">{uploading ? 'Uploading…' : 'Add Images'}</span>
            </label>
          </li>
        )}
      </ul>
      <p className="mt-4 text-[10px] text-[#A67B5B] italic">Up to {MAX_PHOTOS} photos. The first is the cover; use the star to change it.</p>
    </div>
  );
}
