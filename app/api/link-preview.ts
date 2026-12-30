import { linkPreviewHtml, productIdFromPath } from '../../server/src/linkPreview.ts';
import type { PreviewProduct } from '../../server/src/linkPreview.ts';

// Reached only by link-preview robots (see vercel.json). Reads one active product with the
// public (publishable) key, the same access any visitor has. Any failure → shop card.
async function findProduct(id: string): Promise<PreviewProduct | null> {
  const base = process.env.VITE_SUPABASE_URL, key = process.env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY;
  if (!base || !key) return null;
  try {
    const url = `${base}/rest/v1/products?id=eq.${id}&is_active=eq.true&select=name,description,price,image&limit=1`;
    const response = await fetch(url, { headers: { apikey: key }, signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    const [row] = await response.json() as PreviewProduct[];
    return row && typeof row.name === 'string' && Number.isFinite(Number(row.price)) ? { ...row, price: Number(row.price) } : null;
  } catch { return null; }
}

export default { async fetch(request: Request) {
  const url = new URL(request.url);
  const raw = url.searchParams.get('path') || '/';
  const path = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/';
  const id = productIdFromPath(path);
  const html = linkPreviewHtml({ product: id ? await findProduct(id) : null, pageUrl: url.origin + path, siteUrl: url.origin });
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=600' } });
} };
