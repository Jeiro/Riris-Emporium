import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  MAX_PHOTO_SIDE,
  WEBP_QUALITY,
  JPEG_QUALITY,
  fitWithin,
  shrunkFileName,
  isShrunkPath,
  uploadPhoto,
  encodeShrunk,
} from '../src/lib/photoShrink.ts';

test('photos are capped at 1600px and kept clear (WebP 0.88, JPEG 0.90)', () => {
  assert.equal(MAX_PHOTO_SIDE, 1600);
  assert.equal(WEBP_QUALITY, 0.88);
  assert.equal(JPEG_QUALITY, 0.9);
});

test('fitWithin keeps the shape and never enlarges', () => {
  assert.deepEqual(fitWithin(4032, 2268), { width: 1600, height: 900 });
  assert.deepEqual(fitWithin(2268, 4032), { width: 900, height: 1600 });
  assert.deepEqual(fitWithin(809, 1080), { width: 809, height: 1080 });
  assert.deepEqual(fitWithin(100000, 10), { width: 1600, height: 1 });
});

test('shrunkFileName builds a tidy, unique, marked name', () => {
  assert.equal(
    shrunkFileName('IMG 0042.HEIC', 'webp', 1700000000000, 'abc123'),
    'products/1700000000000-abc123-img-0042-1600.webp',
  );
  assert.equal(shrunkFileName('.jpg', 'jpg', 1, 'r'), 'products/1-r-photo-1600.jpg');
  const long = shrunkFileName(`${'a'.repeat(80)}.png`, 'webp', 1, 'r');
  assert.equal(long, `products/1-r-${'a'.repeat(40)}-1600.webp`);
});

test('isShrunkPath recognises the -1600 marker only', () => {
  assert.equal(isShrunkPath('products/1-r-x-1600.webp'), true);
  assert.equal(isShrunkPath('products/1-r-x-1600.jpg'), true);
  assert.equal(isShrunkPath('products/1-r-IMG_1.jpeg'), false);
  assert.equal(isShrunkPath('products/1-r-IMG_1600.jpeg'), false);
});

function fakeBucket(result = { error: null }) {
  const calls = [];
  return {
    calls,
    upload: async (path, body, opts) => {
      calls.push({ path, body, opts });
      return result;
    },
    getPublicUrl: (path) => ({ data: { publicUrl: `https://cdn.example/${path}` } }),
  };
}

test('uploadPhoto uploads the shrunk WebP with long caching', async () => {
  const bucket = fakeBucket();
  const blob = new Blob(['small'], { type: 'image/webp' });
  const file = new File(['big'], 'Ring.JPG', { type: 'image/jpeg' });
  const result = await uploadPhoto(bucket, file, async () => ({ blob, ext: 'webp' }));
  assert.equal(bucket.calls.length, 1);
  const [call] = bucket.calls;
  assert.match(call.path, /^products\/\d+-[a-z0-9]+-ring-1600\.webp$/);
  assert.equal(call.body, blob);
  assert.deepEqual(call.opts, { contentType: 'image/webp', cacheControl: '31536000', upsert: false });
  assert.deepEqual(result, { url: `https://cdn.example/${call.path}`, path: call.path });
});

test('uploadPhoto falls back to the original when the browser cannot read it (HEIC)', async () => {
  const bucket = fakeBucket();
  const file = new File(['heic'], 'ring.heic', { type: 'image/heic' });
  await uploadPhoto(bucket, file, async () => {
    throw new Error('cannot decode');
  });
  assert.equal(bucket.calls.length, 1);
  const [call] = bucket.calls;
  assert.equal(call.body, file);
  assert.match(call.path, /^products\/\d+-[a-z0-9]+-ring\.heic$/);
  assert.deepEqual(call.opts, { contentType: 'image/heic', cacheControl: '31536000', upsert: false });
});

test('uploadPhoto reports a storage refusal', async () => {
  const bucket = fakeBucket({ error: { message: 'denied' } });
  const file = new File(['x'], 'ring.jpg', { type: 'image/jpeg' });
  await assert.rejects(
    uploadPhoto(bucket, file, async () => ({ blob: new Blob(['y']), ext: 'webp' })),
    { message: 'Upload failed: denied' },
  );
});

test('the product upload service goes through uploadPhoto', () => {
  const src = readFileSync(new URL('../src/services/imageService.ts', import.meta.url), 'utf8');
  assert.match(src, /uploadPhoto\(/);
  assert.doesNotMatch(src, /\.upload\(filePath, file\)/);
});

// A canvas stand-in that records drawing and can pretend WebP is unsupported (Safari).
function fakeCanvasFactory({ webp }) {
  const ops = [];
  const make = (width, height) => {
    ops.push(['canvas', width, height]);
    const ctx = {
      set globalCompositeOperation(v) { ops.push(['composite', v]); },
      set fillStyle(v) { ops.push(['fillStyle', v]); },
      set imageSmoothingEnabled(v) {},
      set imageSmoothingQuality(v) {},
      fillRect: (...a) => ops.push(['fillRect', ...a]),
      drawImage: (_img, ...a) => ops.push(['drawImage', ...a]),
    };
    return {
      getContext: () => ctx,
      convertToBlob: async ({ type, quality }) => {
        ops.push(['encode', type, quality]);
        return new Blob(['x'], { type: type === 'image/webp' && !webp ? 'image/png' : type });
      },
    };
  };
  return { ops, make };
}

test('Chrome path: one WebP encode at 0.88, no background added', async () => {
  const { ops, make } = fakeCanvasFactory({ webp: true });
  const out = await encodeShrunk({ width: 4032, height: 2268 }, make);
  assert.equal(out.ext, 'webp');
  assert.deepEqual(ops, [['canvas', 1600, 900], ['drawImage', 0, 0, 1600, 900], ['encode', 'image/webp', 0.88]]);
});

test('iPhone path: see-through areas become white before the JPEG encode', async () => {
  const { ops, make } = fakeCanvasFactory({ webp: false });
  const out = await encodeShrunk({ width: 800, height: 600 }, make);
  assert.equal(out.ext, 'jpg');
  assert.deepEqual(ops.slice(3), [
    ['composite', 'destination-over'],
    ['fillStyle', '#FFFFFF'],
    ['fillRect', 0, 0, 800, 600],
    ['encode', 'image/jpeg', 0.9],
  ]);
});
