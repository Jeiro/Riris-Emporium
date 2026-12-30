import type { CategoryTile } from './homeShowcase.ts';
import type { ProductFilters } from '../types';

export type ShopChip = { label: string; category: string | undefined; count: number | null; active: boolean };
export type Catalogue = { total: number; complete: boolean };

// "All" first, then one chip per category in the order given. Counts are null when unknown:
// category counts only show when every product was fetched.
export function shopChips(
  tiles: CategoryTile[],
  activeCategory: string | undefined,
  catalogue: Catalogue | null,
): ShopChip[] {
  const chips: ShopChip[] = [
    { label: 'All', category: undefined, count: catalogue ? catalogue.total : null, active: !activeCategory },
    ...tiles.map((tile) => ({
      label: tile.name,
      category: tile.name,
      count: catalogue?.complete ? tile.count : null,
      active: tile.name === activeCategory,
    })),
  ];
  if (activeCategory && !tiles.some((tile) => tile.name === activeCategory)) {
    chips.push({ label: activeCategory, category: activeCategory, count: null, active: true });
  }
  return chips;
}

// Change only the category; back to page 1, everything else kept.
export function withCategory(filters: ProductFilters, category: string | undefined): ProductFilters {
  return { ...filters, category, page: 1 };
}
