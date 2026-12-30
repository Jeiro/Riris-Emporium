import { useEffect, useState } from 'react';
import type { Product } from '../../types';
import { productService } from '../../services';
import { moreLikeThis } from '../../lib/productPageView';
import { ProductGrid } from './ProductGrid';

export function MoreLikeThis({ product }: { product: Product }) {
  const [all, setAll] = useState<Product[]>([]);

  useEffect(() => {
    let cancelled = false;
    productService
      .getProducts({ limit: 48 })
      .then((res) => {
        if (!cancelled) setAll(res.data);
      })
      .catch(() => {
        if (!cancelled) setAll([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const picks = moreLikeThis(product, all);
  if (picks.length === 0) return null;

  return (
    <section className="container-custom pb-12 lg:pb-16" aria-labelledby="more-like-this">
      <h2
        id="more-like-this"
        className="text-3xl lg:text-4xl text-[#5D3A1A] mb-8"
        style={{ fontFamily: 'Playfair Display, serif' }}
      >
        More like this
      </h2>
      <ProductGrid products={picks} />
    </section>
  );
}
