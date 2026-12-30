// Link previews: chat apps (WhatsApp, Facebook, Telegram, ...) read a page's Open Graph
// tags without running its JavaScript. vercel.json sends only those robots to
// api/link-preview, which answers with this small page; shoppers get the normal site.

export const SITE_NAME = 'Riris Emporium';
export const SITE_DESCRIPTION = 'Exquisite collections for the modern connoisseur. Jewellery from Riris Emporium, ordered through WhatsApp.';
export const PREVIEW_BOTS = '.*(WhatsApp|facebookexternalhit|facebookcatalog|meta-externalagent|TelegramBot|Twitterbot|Slackbot|Discordbot|LinkedInBot|Pinterest|SkypeUriPreview|Applebot|Iframely|Embedly|redditbot).*';

export interface PreviewProduct { name: string; description?: string | null; price: number; image?: string | null }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function productIdFromPath(path: string): string | null {
  const match = /^\/product\/([^/?#]+)\/?$/.exec(path);
  const id = match?.[1].toLowerCase();
  return id && UUID.test(id) ? id : null;
}

const escape = (value: string) => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const naira = (price: number) => '₦' + price.toLocaleString('en-NG', { maximumFractionDigits: 2 });
const httpsUrl = (value: string | null | undefined) => {
  try { return value && new URL(value).protocol === 'https:' ? value : null; } catch { return null; }
};

export function linkPreviewHtml({ product, pageUrl, siteUrl }: { product: PreviewProduct | null; pageUrl: string; siteUrl: string }): string {
  const title = product ? product.name.trim() : SITE_NAME;
  const about = product
    ? `${naira(product.price)} · ${(product.description ?? '').replace(/\s+/g, ' ').trim() || SITE_DESCRIPTION}`
    : SITE_DESCRIPTION;
  const description = about.length > 200 ? about.slice(0, 199).trimEnd() + '…' : about;
  const image = httpsUrl(product?.image) ?? siteUrl + '/og-default.png';
  const meta = (key: 'property' | 'name', name: string, content: string) => `<meta ${key}="${name}" content="${escape(content)}">`;
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    `<title>${escape(product ? `${title} | ${SITE_NAME}` : SITE_NAME)}</title>`,
    meta('name', 'description', description),
    meta('property', 'og:site_name', SITE_NAME),
    meta('property', 'og:type', product ? 'product' : 'website'),
    meta('property', 'og:title', title),
    meta('property', 'og:description', description),
    meta('property', 'og:image', image),
    meta('property', 'og:url', pageUrl),
    meta('name', 'twitter:card', 'summary_large_image'),
    `<link rel="canonical" href="${escape(pageUrl)}">`,
    `</head><body><a href="${escape(pageUrl)}">${escape(title)}</a></body></html>`,
  ].join('\n');
}
