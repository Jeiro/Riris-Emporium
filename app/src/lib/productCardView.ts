// Small decisions for the product card, kept pure so tests can pin them.

interface PhotoSource {
  images?: string[] | null;
  image?: string | null;
}

const usable = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

/** First non-blank photo from images[], else a non-blank legacy image, else null. */
export function cardPhoto(product: PhotoSource): string | null {
  const fromList = (product.images ?? []).find(usable);
  if (fromList) return fromList;
  return usable(product.image) ? product.image : null;
}

/** First letter of the name, upper-cased; 'R' (for Riri's) when there is no name. */
export function initialOf(name: string | undefined): string {
  const first = (name ?? '').trim().charAt(0);
  return first ? first.toUpperCase() : 'R';
}
