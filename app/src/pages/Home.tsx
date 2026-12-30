import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { ProductGrid } from '../components/product/ProductGrid';
import { HeroShimmer } from '../components/home/HeroShimmer';
import { CategoryMarquee } from '../components/home/CategoryMarquee';
import { CategoryTiles } from '../components/home/CategoryTiles';
import { HowOrdering } from '../components/home/HowOrdering';
import { TrustLine } from '../components/home/TrustLine';
import { categoryTiles, heroPhotos, weekPieces } from '../lib/homeShowcase';
import { productService } from '../services';
import type { Product } from '../types';

function SectionHeading({ title, link, linkText }: { title: string; link?: string; linkText?: string }) {
  return (
    <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
      <h2 className="text-3xl lg:text-5xl font-bold text-[#5D3A1A]" style={{ fontFamily: 'Playfair Display, serif' }}>
        {title}
      </h2>
      {link && (
        <Link to={link} className="group flex items-center gap-2 text-sm font-semibold text-[#8B5A2B] hover:text-[#6B4423]">
          {linkText} <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
        </Link>
      )}
    </div>
  );
}

export const Home = () => {
  const [featured, setFeatured] = useState<Product[]>([]);
  const [all, setAll] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const [featuredProducts, allProducts] = await Promise.all([
          productService.getFeaturedProducts(8),
          productService.getProducts({ limit: 48 }).then((r) => r.data),
        ]);
        setFeatured(featuredProducts);
        setAll(allProducts);
      } catch (error) {
        if (import.meta.env.DEV) console.error('Error fetching products:', error);
        setFeatured([]);
        setAll([]);
      } finally {
        setIsLoading(false);
      }
    };
    fetchProducts();
  }, []);

  const hero = useMemo(() => heroPhotos(featured, all), [featured, all]);
  const tiles = useMemo(() => categoryTiles(all), [all]);
  const newArrivals = useMemo(() => all.slice(0, 4), [all]);
  const pieces = useMemo(() => weekPieces(featured, all), [featured, all]);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F5F1E8]">
      <HeroShimmer photos={hero} loading={isLoading} />

      <CategoryMarquee tiles={tiles} />

      <section className="container-custom py-16 lg:py-24">
        <SectionHeading title="This week's pieces" link="/shop" linkText="View all" />
        <ProductGrid products={pieces} isLoading={isLoading} />
      </section>

      {tiles.length > 0 && (
        <section className="container-custom pb-16 lg:pb-24">
          <SectionHeading title="Shop by category" />
          <CategoryTiles tiles={tiles} />
        </section>
      )}

      <HowOrdering />

      <TrustLine />

      <section className="container-custom pb-16 lg:pb-24">
        <SectionHeading title="New arrivals" link="/shop" linkText="View all" />
        <ProductGrid products={newArrivals} isLoading={isLoading} />
      </section>
    </div>
  );
};
