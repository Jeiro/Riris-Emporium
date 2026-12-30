import type { Product } from '../types';

/** WhatsApp share link; the whole message is encoded so names with & or # survive. */
export function whatsappShareUrl(name: string, pageUrl: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${name} ${pageUrl}`)}`;
}

const idOf = (p: Product): string | undefined => p._id ?? (p as { id?: string }).id;

/** Other pieces, same category first, then the rest; at most n. */
export function moreLikeThis(product: Product, all: Product[], n = 4): Product[] {
  const self = idOf(product);
  const others = all.filter((p) => idOf(p) !== self);
  const same = others.filter((p) => p.category === product.category);
  const rest = others.filter((p) => p.category !== product.category);
  return [...same, ...rest].slice(0, n);
}
