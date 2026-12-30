import test from 'node:test';
import assert from 'node:assert/strict';
import { NAV_LINKS, isActivePath, categoryCounts, fetchAllCategories, formatNgPhone, nextFocusIndex, dropdownOnRoute } from '../src/lib/siteNav.ts';
import { loadCategoryCountsOnce, resetCategoryCountsCache } from '../src/hooks/useCategoryCounts.ts';

test('NAV_LINKS are Home, Shop, About, Contact', () => {
  assert.deepEqual(NAV_LINKS.map((l) => [l.name, l.href]), [['Home', '/'], ['Shop', '/shop'], ['About', '/about'], ['Contact', '/contact']]);
});
test('isActivePath: home only exact, others by path segment', () => {
  assert.equal(isActivePath('/', '/'), true);
  assert.equal(isActivePath('/shop', '/'), false);
  assert.equal(isActivePath('/shop', '/shop'), true);
  assert.equal(isActivePath('/shop/x', '/shop'), true);
  assert.equal(isActivePath('/shopping', '/shop'), false);
});
test('categoryCounts trims, skips empty, orders by count then name', () => {
  const rows = [{ category: 'Pearl necklace' }, { category: ' Pearl necklace ' }, { category: 'Jean chain' }, { category: 'Engraved jewelry' }, { category: '' }, { category: null }];
  assert.deepEqual(categoryCounts(rows), [
    { name: 'Pearl necklace', count: 2, href: '/shop?category=Pearl%20necklace' },
    { name: 'Engraved jewelry', count: 1, href: '/shop?category=Engraved%20jewelry' },
    { name: 'Jean chain', count: 1, href: '/shop?category=Jean%20chain' },
  ]);
});
test('fetchAllCategories pages until a short page (more than 1000 products)', async () => {
  const calls = [];
  const total = 2345;
  const rows = await fetchAllCategories(async (from, to) => {
    calls.push([from, to]);
    return Array.from({ length: Math.max(0, Math.min(to, total - 1) - from + 1) }, () => ({ category: 'A' }));
  });
  assert.equal(rows.length, 2345);
  assert.deepEqual(calls, [[0, 999], [1000, 1999], [2000, 2999]]);
});
test('formatNgPhone formats the shop number', () => {
  assert.equal(formatNgPhone('2348072105878'), '+234 807 210 5878');
  assert.equal(formatNgPhone('15551234'), '+15551234');
});
test('nextFocusIndex wraps both ways', () => {
  assert.equal(nextFocusIndex(4, 5, false), 0);
  assert.equal(nextFocusIndex(0, 5, true), 4);
  assert.equal(nextFocusIndex(2, 5, false), 3);
  assert.equal(nextFocusIndex(-1, 5, false), 0);
  assert.equal(nextFocusIndex(-1, 5, true), 4);
});
test('loadCategoryCountsOnce shares one load and turns failure into []', async () => {
  resetCategoryCountsCache();
  let n = 0;
  const load = async () => { n += 1; return [{ name: 'A', count: 1, href: '/shop?category=A' }]; };
  const [a, b] = await Promise.all([loadCategoryCountsOnce(load), loadCategoryCountsOnce(load)]);
  assert.equal(n, 1);
  assert.deepEqual(a, b);
  resetCategoryCountsCache();
  assert.deepEqual(await loadCategoryCountsOnce(async () => { throw new Error('offline'); }), []);
  assert.equal(n, 1);
  assert.deepEqual(await loadCategoryCountsOnce(load), [{ name: 'A', count: 1, href: '/shop?category=A' }]); // failure not cached
});

test('dropdownOnRoute: a route change closes for good, same path is unchanged', () => {
  const open = { open: true, path: '/shop' };
  assert.deepEqual(dropdownOnRoute(open, '/shop'), open);
  const closed = dropdownOnRoute(open, '/about');
  assert.deepEqual(closed, { open: false, path: '/about' });
  assert.deepEqual(dropdownOnRoute(closed, '/shop'), { open: false, path: '/shop' });
});
