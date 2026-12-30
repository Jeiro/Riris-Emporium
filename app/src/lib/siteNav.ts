export type NavLink = { name: string; href: string };

export const NAV_LINKS: NavLink[] = [
  { name: 'Home', href: '/' },
  { name: 'Shop', href: '/shop' },
  { name: 'About', href: '/about' },
  { name: 'Contact', href: '/contact' },
];

// Home matches only itself; other links match their path or any sub-path.
export function isActivePath(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export type CategoryCount = { name: string; count: number; href: string };

// Same trimming and ordering rules as categoryTiles in homeShowcase.ts.
export function categoryCounts(rows: { category: string | null }[]): CategoryCount[] {
  const counts = new Map<string, CategoryCount>();
  for (const row of rows) {
    const name = row.category?.trim();
    if (!name) continue;
    const entry = counts.get(name) ?? {
      name,
      count: 0,
      href: `/shop?category=${encodeURIComponent(name)}`,
    };
    entry.count += 1;
    counts.set(name, entry);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

// Pages through every row so counts stay exact past the 1000-row request limit.
export async function fetchAllCategories(
  fetchPage: (from: number, to: number) => Promise<{ category: string | null }[]>,
  pageSize = 1000,
): Promise<{ category: string | null }[]> {
  const all: { category: string | null }[] = [];
  for (let from = 0; ; from += pageSize) {
    const page = await fetchPage(from, from + pageSize - 1);
    all.push(...page);
    if (page.length < pageSize) return all;
  }
}

export function formatNgPhone(digits: string): string {
  if (/^234\d{10}$/.test(digits)) {
    return `+234 ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9)}`;
  }
  return `+${digits}`;
}

// Next focus position inside a focus trap, wrapping at both ends.
export function nextFocusIndex(current: number, count: number, backwards: boolean): number {
  if (current === -1) return backwards ? count - 1 : 0;
  if (backwards) return current <= 0 ? count - 1 : current - 1;
  return current >= count - 1 ? 0 : current + 1;
}

export type DropdownState = { open: boolean; path: string };

// A dropdown belongs to the page it was opened on: any route change closes it for good.
export function dropdownOnRoute(state: DropdownState, pathname: string): DropdownState {
  return state.path === pathname ? state : { open: false, path: pathname };
}
