import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { Product } from '../../types';

// Where each floating photo sits, in the order the photos arrive.
const SLOTS = [
  'float-a left-[4%] top-10 w-[46%]',
  'float-b right-[4%] top-0 w-[48%]',
  'float-c left-[30%] bottom-0 w-[40%]',
];

export function HeroShimmer({ photos, loading = false }: { photos: Product[]; loading?: boolean }) {
  const lead = photos[0];
  return (
    <section className="container-custom pt-10 pb-20 lg:pt-16 lg:pb-28">
      <div className="flex flex-col lg:flex-row lg:items-center gap-12">
        <div className="rise min-w-0 lg:flex-1">
          <p className="mb-5 text-xs sm:text-[13px] font-semibold tracking-[0.22em] text-[#8B5A2B]">
            JEWELLERY · ORDERED ON WHATSAPP
          </p>
          <h1
            className="text-[44px] sm:text-6xl lg:text-[80px] font-bold leading-[1.02] text-[#5D3A1A]"
            style={{ fontFamily: 'Playfair Display, serif' }}
          >
            Pieces that catch <span className="shimmer-text italic">the light.</span>
          </h1>
          <p className="mt-7 max-w-[30rem] text-lg leading-relaxed text-[#7A5536]">
            Pearl necklaces, jean chains and necklaces engraved with a name. Pick yours in a few taps
            and finish the order with us on WhatsApp.
          </p>
          <div className="mt-10 flex flex-wrap gap-4">
            <Link
              to="/shop"
              className="inline-flex items-center gap-2.5 rounded-full bg-[#5D3A1A] px-7 py-4 font-semibold text-[#FAF7F2] transition-transform hover:-translate-y-0.5 hover:bg-[#3B1F0A]"
            >
              Shop the collection <ArrowRight size={18} />
            </Link>
            <a
              href="#how-ordering"
              className="inline-flex items-center rounded-full border-[1.5px] border-[#8B5A2B] px-7 py-4 font-semibold text-[#5D3A1A] transition-transform hover:-translate-y-0.5"
            >
              How ordering works
            </a>
          </div>
        </div>

        {(loading || photos.length > 0) && (
          <div className="relative w-full min-w-0 shrink-0 h-[380px] sm:h-[480px] lg:h-[560px] lg:flex-1">
            {photos.map((product, i) => (
              <Link
                key={product._id}
                to={`/product/${product._id}`}
                className={`absolute block aspect-[3/4] ${SLOTS[i]}`}
                aria-label={product.name}
              >
                <img
                  src={product.images[0]}
                  alt={product.name}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  fetchPriority={i === 0 ? 'high' : 'auto'}
                  decoding="async"
                  className="h-full w-full rounded-3xl border-[6px] border-[#FAF7F2] object-cover shadow-[0_30px_60px_rgba(93,58,26,0.25)]"
                />
              </Link>
            ))}
            {lead && (
              <div className="float-c absolute right-[2%] bottom-16 rounded-2xl bg-[#FAF7F2] px-4 py-3 shadow-[0_16px_32px_rgba(93,58,26,0.18)]">
                <div className="max-w-[11rem] truncate text-xs font-semibold text-[#8B5A2B]">{lead.name}</div>
                <div className="text-xl font-bold text-[#5D3A1A]" style={{ fontFamily: 'Playfair Display, serif' }}>
                  ₦{lead.price.toLocaleString()}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
