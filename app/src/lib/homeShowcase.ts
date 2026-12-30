import type { Product } from '../types';

export type CategoryTile = { name: string; href: string; image: string | null; count: number };

function photoOf(product: Product): string | null {
  const first = product.images?.[0];
  return typeof first === 'string' && first.trim() ? first : null;
}

// The shop's real categories, biggest first, each with its first product photo.
export function categoryTiles(products: Product[]): CategoryTile[] {
  const tiles = new Map<string, CategoryTile>();
  for (const product of products) {
    const name = product.category?.trim();
    if (!name) continue;
    const tile = tiles.get(name) ?? {
      name,
      href: `/shop?category=${encodeURIComponent(name)}`,
      image: null,
      count: 0,
    };
    tile.count += 1;
    tile.image ??= photoOf(product);
    tiles.set(name, tile);
  }
  return [...tiles.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

// Up to n products with a photo for the hero: featured ones first, then the rest.
export function heroPhotos(featured: Product[], all: Product[], n = 3): Product[] {
  const picked: Product[] = [];
  const seen = new Set<string>();
  for (const product of [...featured, ...all]) {
    if (picked.length >= n) break;
    if (seen.has(product._id) || !photoOf(product)) continue;
    seen.add(product._id);
    picked.push(product);
  }
  return picked;
}

// "This week's pieces": the featured products, topped up to n with others when few are featured.
export function weekPieces(featured: Product[], all: Product[], n = 4): Product[] {
  if (featured.length >= n) return featured;
  const seen = new Set(featured.map((p) => p._id));
  return [...featured, ...all.filter((p) => !seen.has(p._id))].slice(0, n);
}
