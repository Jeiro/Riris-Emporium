import { useEffect, useState } from 'react';
import type { CategoryCount } from '../lib/siteNav.ts';

let cached: Promise<CategoryCount[]> | null = null;

// One shared load per page visit; a failure resolves to [] and is not kept, so a later call may retry.
export function loadCategoryCountsOnce(load: () => Promise<CategoryCount[]>): Promise<CategoryCount[]> {
  if (!cached) {
    const attempt: Promise<CategoryCount[]> = load().catch(() => {
      if (cached === attempt) cached = null;
      return [];
    });
    cached = attempt;
  }
  return cached;
}

export function resetCategoryCountsCache(): void {
  cached = null;
}

export function useCategoryCounts(enabled = true): CategoryCount[] {
  const [counts, setCounts] = useState<CategoryCount[]>([]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    loadCategoryCountsOnce(() =>
      import('../services/productService').then((m) => m.productService.getCategoryCounts()),
    ).then((result) => {
      if (active) setCounts(result);
    });
    return () => {
      active = false;
    };
  }, [enabled]);

  return counts;
}
