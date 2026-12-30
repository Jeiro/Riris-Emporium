import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { CategoryTiles } from '../components/home/CategoryTiles';
import { HowOrdering } from '../components/home/HowOrdering';
import { TrustLine } from '../components/home/TrustLine';
import { categoryTiles } from '../lib/homeShowcase';
import { WHATSAPP_URL } from '../lib/whatsappCheckout';
import { productService } from '../services';
import type { Product } from '../types';

const RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5A2B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2]';

export const About = () => {
  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    let cancelled = false;
    productService
      .getProducts({ limit: 100 })
      .then((r) => {
        if (!cancelled) setProducts(r.data);
      })
      .catch(() => {
        if (!cancelled) setProducts([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const tiles = useMemo(() => categoryTiles(products), [products]);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F5F1E8]">
      <section className="bg-[#FAF7F2] py-16 lg:py-24">
        <div className="container-custom">
          <div className="max-w-3xl">
            <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-[#8B5A2B]">About Riris</p>
            <h1
              className="mb-6 text-4xl font-bold text-[#3B1F0A] md:text-5xl lg:text-6xl"
              style={{ fontFamily: 'Playfair Display, serif' }}
            >
              Jewellery chosen with care, ordered on WhatsApp.
            </h1>
            <p className="mb-8 text-lg leading-relaxed text-[#5D3A1A]">
              Riris Emporium is a jewellery shop in Nigeria. The pieces on this site are the ones in stock. Every
              order is confirmed personally on WhatsApp, and delivery is arranged with you.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/shop"
                className={`inline-flex min-h-11 items-center justify-center rounded-full bg-[#5D3A1A] px-6 text-sm font-semibold text-[#FAF7F2] hover:bg-[#3B1F0A] motion-safe:transition-colors ${RING}`}
              >
                Browse pieces
              </Link>
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#5D3A1A] px-6 text-sm font-semibold text-[#5D3A1A] hover:bg-[#E8DFD0] motion-safe:transition-colors ${RING}`}
              >
                <MessageCircle size={18} aria-hidden="true" />
                Order on WhatsApp
              </a>
            </div>
          </div>
        </div>
      </section>

      {tiles.length > 0 && (
        <section className="container-custom py-16 lg:py-24">
          <h2
            className="mb-10 text-3xl font-bold text-[#5D3A1A] lg:text-5xl"
            style={{ fontFamily: 'Playfair Display, serif' }}
          >
            Shop by category
          </h2>
          <CategoryTiles tiles={tiles} />
        </section>
      )}

      <HowOrdering />

      <TrustLine />
    </div>
  );
};
