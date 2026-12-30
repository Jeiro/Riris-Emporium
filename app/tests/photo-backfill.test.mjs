import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planBackfill, replaceUrl, runBackfill } from '../src/lib/photoBackfill.ts';

const BASE = 'https://zsbsvlizuisbjnbtyezq.supabase.co/storage/v1/object/public/product-images/products/';
const A = BASE + 'a.jpeg';
const B = BASE + 'b.jpeg';
const DONE = BASE + 'x-1600.webp';
const OUTSIDE = 'https://images.unsplash.com/photo-123?w=800';

// An in-memory store with the same shape as the real one.
function fakeStore(rows, { extraOnReload = [], failDownload = [] } = {}) {
  const state = rows.map((r) => ({ ...r, images: r.images ? [...r.images] : r.images }));
  const log = { downloads: [], uploads: [], updates: [], removed: [] };
  let listed = 0;
  const deps = {
    listRows: async () => {
      listed += 1;
      const copy = state.map((r) => ({ ...r }));
      return listed > 1 ? [...copy, ...extraOnReload] : copy;
    },
    download: async (path) => {
      log.downloads.push(path);
      if (failDownload.includes(path)) throw new Error('network down');
      return new Blob(['original']);
    },
    upload: async (path) => {
      log.uploads.push(path);
      return BASE + path.replace(/^products\//, '');
    },
    updateRow: async (id, patch) => {
      log.updates.push({ id, patch });
      Object.assign(state.find((r) => r.id === id), patch);
    },
    remove: async (path) => {
      log.removed.push(path);
    },
    shrink: async () => ({ blob: new Blob(['x']), ext: 'webp' }),
  };
  return { state, log, deps };
}

test('planBackfill lists each bucket photo once and skips the rest', () => {
  const plan = planBackfill([
    { id: '1', image: A },
    { id: '2', image: A },
    { id: '3', image: B },
    { id: '4', image: OUTSIDE },
    { id: '5', image: null },
    { id: '6', image: DONE },
    { id: '7', image: '' },
  ]);
  assert.deepEqual(plan, [
    { url: A, path: 'products/a.jpeg', productIds: ['1', '2'] },
    { url: B, path: 'products/b.jpeg', productIds: ['3'] },
  ]);
});

test('planBackfill also covers gallery photos', () => {
  const plan = planBackfill([{ id: '1', image: A, images: [A, B] }]);
  assert.deepEqual(plan.map((p) => p.path), ['products/a.jpeg', 'products/b.jpeg']);
  assert.deepEqual(plan[1].productIds, ['1']);
});

test('replaceUrl swaps every occurrence, and only touches images when it exists', () => {
  assert.deepEqual(replaceUrl({ id: '1', image: A, images: [A, B] }, A, 'N'), { image: 'N', images: ['N', B] });
  assert.deepEqual(replaceUrl({ id: '1', image: A }, A, 'N'), { image: 'N' });
});

test('a photo shared by two products is shrunk once and both point at it', async () => {
  const { state, log, deps } = fakeStore([
    { id: '1', image: A },
    { id: '2', image: A },
    { id: '3', image: B },
    { id: '4', image: OUTSIDE },
  ]);
  const progress = [];
  const result = await runBackfill(deps, (done, total) => progress.push([done, total]));
  assert.deepEqual(result, { shrunk: 2, removed: 2, failed: [] });
  assert.equal(log.downloads.length, 2);
  assert.equal(state[0].image, state[1].image);
  assert.match(state[0].image, /-a-1600\.webp$/);
  assert.match(state[2].image, /-b-1600\.webp$/);
  assert.equal(state[3].image, OUTSIDE);
  assert.deepEqual(log.removed.sort(), ['products/a.jpeg', 'products/b.jpeg']);
  assert.deepEqual(progress.at(-1), [2, 2]);
});

test('two gallery photos of one product both end up replaced', async () => {
  const { state, deps } = fakeStore([{ id: '1', image: A, images: [A, B] }]);
  await runBackfill(deps);
  assert.match(state[0].images[0], /-a-1600\.webp$/);
  assert.match(state[0].images[1], /-b-1600\.webp$/);
  assert.equal(state[0].image, state[0].images[0]);
});

test('an original still used by a product is not deleted', async () => {
  const { log, deps } = fakeStore([{ id: '1', image: A }], { extraOnReload: [{ id: '9', image: A }] });
  const result = await runBackfill(deps);
  assert.equal(result.removed, 0);
  assert.deepEqual(log.removed, []);
});

test('running it again after it finished does nothing', async () => {
  const first = fakeStore([{ id: '1', image: A }, { id: '2', image: B }]);
  await runBackfill(first.deps);
  const second = fakeStore(first.state);
  const result = await runBackfill(second.deps);
  assert.deepEqual(result, { shrunk: 0, removed: 0, failed: [] });
  assert.equal(second.log.downloads.length, 0);
});

test('one photo failing does not stop the others, and its original is kept', async () => {
  const { state, log, deps } = fakeStore([{ id: '1', image: A }, { id: '2', image: B }], {
    failDownload: ['products/b.jpeg'],
  });
  const result = await runBackfill(deps);
  assert.equal(result.shrunk, 1);
  assert.deepEqual(result.failed, [{ path: 'products/b.jpeg', message: 'network down' }]);
  assert.match(state[0].image, /-a-1600\.webp$/);
  assert.equal(state[1].image, B);
  assert.deepEqual(log.removed, ['products/a.jpeg']);
});

test('the admin Products page shows the tool on the live store only', () => {
  const src = readFileSync(new URL('../src/pages/admin/Products.tsx', import.meta.url), 'utf8');
  assert.match(src, /mainStore && <ShrinkPhotosButton /);
  const button = readFileSync(new URL('../src/components/admin/ShrinkPhotosButton.tsx', import.meta.url), 'utf8');
  assert.match(button, /assertStoreWritable\(\)/);
  assert.match(button, /Make every product photo smaller \(1600px WebP\) and delete the full-size originals\?/);
});

test('new names drop the old upload timestamp prefix', async () => {
  const OLD = BASE + '1793986250630-3atneol29-IMG_7309.jpeg';
  const { state, deps } = fakeStore([{ id: '1', image: OLD }]);
  await runBackfill(deps);
  assert.match(state[0].image, /\/products\/\d+-[a-z0-9]+-img-7309-1600\.webp$/);
  assert.doesNotMatch(state[0].image, /1793986250630/);
});

test('a run cut short has already deleted the originals it replaced', async () => {
  const { state, log, deps } = fakeStore([{ id: '1', image: A }, { id: '2', image: B }]);
  await assert.rejects(
    runBackfill(deps, (done) => {
      if (done === 1) throw new Error('tab closed');
    }),
    { message: 'tab closed' },
  );
  assert.match(state[0].image, /-a-1600\.webp$/);
  assert.deepEqual(log.removed, ['products/a.jpeg']);
  // The re-run finishes the rest.
  const again = await runBackfill(deps);
  assert.deepEqual(again, { shrunk: 1, removed: 1, failed: [] });
  assert.deepEqual(log.removed, ['products/a.jpeg', 'products/b.jpeg']);
});

test('the tool warns before leaving mid-run and refreshes the product list after', () => {
  const page = readFileSync(new URL('../src/pages/admin/Products.tsx', import.meta.url), 'utf8');
  assert.match(page, /mainStore && <ShrinkPhotosButton onDone=\{fetchProducts\} \/>/);
  const button = readFileSync(new URL('../src/components/admin/ShrinkPhotosButton.tsx', import.meta.url), 'utf8');
  assert.match(button, /addEventListener\('beforeunload'/);
  assert.match(button, /removeEventListener\('beforeunload'/);
  assert.match(button, /onDone\?\.\(\)/);
});
