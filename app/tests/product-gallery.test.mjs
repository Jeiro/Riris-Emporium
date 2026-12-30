import test from 'node:test';
import assert from 'node:assert/strict';
import { productWritePayload } from '../src/lib/productPayload.ts';
import { mapSupabaseProductToFrontend } from '../src/lib/dataMapping.ts';
import { MAX_PHOTOS, addPhotos, makeCover, removePhoto, productPhotoUrls } from '../src/lib/productGallery.ts';

const url = n => `https://zsbsvlizuisbjnbtyezq.supabase.co/storage/v1/object/public/product-images/products/${n}.jpg`;
const row = extra => ({ id: 'p1', name: 'Ring', price: 100, stock: 1, created_at: '', updated_at: '', ...extra });

test('saving a product keeps every photo, with the first as the cover', () => {
  const payload = productWritePayload({ images: [url('a'), url('b'), url('c')] });
  assert.deepEqual(payload.images, [url('a'), url('b'), url('c')]);
  assert.equal(payload.image, url('a'));
  const empty = productWritePayload({ images: [] });
  assert.deepEqual(empty.images, []); assert.equal(empty.image, null);
  assert.equal('images' in productWritePayload({ name: 'x' }), false, 'no photo change sends no photo fields');
});

test('a product can have at most 8 photos', () => {
  assert.equal(MAX_PHOTOS, 8);
  const nine = Array.from({ length: 9 }, (_, i) => url(i));
  assert.throws(() => productWritePayload({ images: nine }), /at most 8 photos/);
});

test('reading a product uses the gallery, falling back to the single photo', () => {
  assert.deepEqual(mapSupabaseProductToFrontend(row({ image: url('a'), images: [url('a'), url('b')] })).images, [url('a'), url('b')]);
  assert.deepEqual(mapSupabaseProductToFrontend(row({ image: url('a') })).images, [url('a')], 'before the migration');
  assert.deepEqual(mapSupabaseProductToFrontend(row({ image: url('a'), images: [] })).images, [url('a')]);
  assert.deepEqual(mapSupabaseProductToFrontend(row({ image: null, images: [] })).images, []);
});

test('staff photo grid: add up to the limit, make cover, remove', () => {
  const six = Array.from({ length: 6 }, (_, i) => url(i));
  assert.deepEqual(addPhotos(six, [url('x'), url('y')]).photos.length, 8);
  const over = addPhotos(six, [url('x'), url('y'), url('z')]);
  assert.equal(over.photos.length, 8);
  assert.match(over.message, /Up to 8 photos/);
  assert.equal(addPhotos([url('a')], [url('b')]).message, '');
  assert.deepEqual(makeCover([url('a'), url('b'), url('c')], 2), [url('c'), url('a'), url('b')]);
  assert.deepEqual(makeCover([url('a')], 5), [url('a')], 'out of range leaves the list alone');
  assert.deepEqual(removePhoto([url('a'), url('b')], 0), [url('b')]);
});

test('photos of a deleted product: cover and gallery, each once', () => {
  assert.deepEqual(productPhotoUrls({ image: url('a'), images: [url('a'), url('b')] }), [url('a'), url('b')]);
  assert.deepEqual(productPhotoUrls({ image: url('a') }), [url('a')]);
  assert.deepEqual(productPhotoUrls({ image: null, images: null }), []);
});

test('deleting a product removes only photos no other product still shows', async () => {
  const { unusedPhotoPaths } = await import('../src/lib/productGallery.ts');
  const shared = url('shared'), own = url('own'), outside = 'https://example.com/x.jpg';
  const checked = [];
  const paths = await unusedPhotoPaths([own, shared, outside], async photo => { checked.push(photo); return photo === shared; });
  assert.deepEqual(paths, ['products/own.jpg']);
  assert.deepEqual(checked, [own, shared], 'photos outside our storage are never checked or removed');
  assert.deepEqual(await unusedPhotoPaths([own], async () => { throw new Error('offline'); }), [], 'unsure means keep');
});
