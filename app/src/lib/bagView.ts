// Small decisions for the bag, kept pure so tests can pin them.

/** Trimmed, non-blank image for a bag line, else null (show the initial block). */
export function bagLinePhoto(item: { image?: string | null }): string | null {
  const image = typeof item.image === 'string' ? item.image.trim() : '';
  return image !== '' ? image : null;
}

/** "1 piece" / "2 pieces" / "0 pieces". */
export function bagCountLabel(n: number): string {
  return n === 1 ? '1 piece' : `${n} pieces`;
}

/** Product id of a bag line, whether productId is a string or a populated product. */
export function lineProductId(productId: string | { _id?: string; id?: string }): string {
  if (typeof productId === 'string') return productId;
  return productId._id ?? productId.id ?? '';
}

/** "₦12,000". */
export function formatNaira(amount: number): string {
  return '₦' + amount.toLocaleString();
}
