import type { CategoryTile } from './homeShowcase.ts';
import type { ProductFilters } from '../types';

export type ShopChip = { label: string; category: string | undefined; count: number; active: boolean };

// "All" first, then one chip per category in the order given.
export function shopChips(tiles: CategoryTile[], activeCategory: string | undefined): ShopChip[] {
  return [
    {
      label: 'All',
      category: undefined,
      count: tiles.reduce((sum, tile) => sum + tile.count, 0),
      active: !activeCategory,
    },
    ...tiles.map((tile) => ({
      label: tile.name,
      category: tile.name,
      count: tile.count,
      active: tile.name === activeCategory,
    })),
  ];
}

// Change only the category; back to page 1, everything else kept.
export function withCategory(filters: ProductFilters, category: string | undefined): ProductFilters {
  return { ...filters, category, page: 1 };
}
