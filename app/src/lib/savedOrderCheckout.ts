import type { PendingOrderReceipt } from './pendingOrderContract';
import { orderStages } from './orderStages.ts';
import { WHATSAPP_URL } from './whatsappCheckout.ts';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('The saved order response is invalid.');
  return value as Record<string, unknown>;
}
function lineText(value: unknown, limit: number, optional = false) {
  if (typeof value !== 'string' || value.length > limit || (!optional && !value.trim())
    || [...value].some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) throw new Error('The saved order response is invalid.');
  return value.trim();
}
function money(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > 1_000_000_000_000) throw new Error('The saved order response is invalid.');
  return value;
}
const format = (value: number) => `₦${(value / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Defense against malformed transport, not proof of server identity or payment.
export function savedOrderDraft(value: unknown) {
  const data = object(value);
  if (typeof data.id !== 'string' || !uuid.test(data.id) || data.reference !== `RE-${data.id.toUpperCase()}`
    || data.currency !== 'NGN' || data.paymentStatus !== 'pending' || data.fulfillmentStatus !== 'pending'
    || !['awaiting_delivery_quote','confirmed'].includes(String(data.quoteStatus))
    || !Number.isSafeInteger(data.revision) || Number(data.revision) < 1
    || !Number.isSafeInteger(data.quoteRevision) || Number(data.quoteRevision) < 0
    || !Array.isArray(data.items) || !data.items.length || data.items.length > 100) throw new Error('The saved order response is invalid.');
  const ids = new Set<string>();
  const items = data.items.map(value => {
    const item = object(value);
    if (typeof item.productId !== 'string' || !uuid.test(item.productId) || ids.has(item.productId)
      || typeof item.quantity !== 'number' || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 9999) throw new Error('The saved order response is invalid.');
    ids.add(item.productId);
    const unitAmountMinor = money(item.unitAmountMinor), lineAmountMinor = money(item.lineAmountMinor);
    if (unitAmountMinor * item.quantity !== lineAmountMinor) throw new Error('The saved order response is invalid.');
    return { productId: item.productId, name: lineText(item.name, 200), quantity: item.quantity, unitAmountMinor, lineAmountMinor };
  });
  const subtotal = money(data.subtotalMinor);
  if (subtotal !== items.reduce((sum, item) => sum + item.lineAmountMinor, 0)) throw new Error('The saved order response is invalid.');
  const confirmed = data.quoteStatus === 'confirmed';
  const delivery = confirmed ? money(data.deliveryMinor) : null;
  const total = confirmed ? money(data.totalMinor) : null;
  if ('taxMinor' in data || 'discountMinor' in data
    || (!confirmed && (data.deliveryMinor !== null || data.totalMinor !== null || data.quoteRevision !== 0))
    || (confirmed && (Number(data.quoteRevision) < 1 || total !== subtotal + delivery!))) throw new Error('The saved order response is invalid.');
  const c = object(data.customer);
  const customer = { firstName: lineText(c.firstName,80), lastName: lineText(c.lastName,80,true), email: lineText(c.email,254),
    phone: lineText(c.phone,30), address: lineText(c.address,300), city: lineText(c.city,100), state: lineText(c.state,100), zipCode: lineText(c.zipCode,20,true) };
  const receipt: PendingOrderReceipt = { id: data.id, reference: data.reference as string, currency: 'NGN',
    paymentStatus: 'pending', fulfillmentStatus: 'pending', quoteStatus: confirmed ? 'confirmed' : 'awaiting_delivery_quote',
    revision: Number(data.revision), quoteRevision: Number(data.quoteRevision),
    subtotalMinor: subtotal, deliveryMinor: delivery, totalMinor: total, items, customer };
  const message = [
    'Hello Riris Emporium!', `Order reference: ${receipt.reference}`, 'Payment status: Pending — no payment has been verified.',
    items.map((item,i) => `${i+1}. ${item.name}\nQuantity: ${item.quantity}\nUnit price: ${format(item.unitAmountMinor)}\nLine total: ${format(item.lineAmountMinor)}`).join('\n\n'),
    `Product subtotal: ${format(subtotal)}`,
    ...(confirmed ? [`Quote revision: ${receipt.quoteRevision}\nConfirmed delivery fee: ${format(delivery!)}\nFinal payable amount: ${format(total!)}`] : []),
    `Name: ${customer.firstName} ${customer.lastName}`.trim(), `Phone: ${customer.phone}`, `Email: ${customer.email}`,
    `Delivery address: ${customer.address}, ${customer.city}, ${customer.state}${customer.zipCode ? `, ${customer.zipCode}` : ''}`,
    'Please confirm availability and the final amount, then send your bank details privately. Thank you!',
  ].join('\n\n');
  const url = `${WHATSAPP_URL}?text=${encodeURIComponent(message)}`;
  // Saving succeeded even when a handoff URL is too long. Keep the reference and
  // full message available; never present this as failed order creation or truncate.
  return { receipt, stages: orderStages(receipt), message, url: url.length <= 12000 ? url : null };
}

interface HandoffDependencies {
  createPendingOrder: (request: unknown) => Promise<unknown>;
  isCurrent: () => boolean;
  open: (url: string, target: string, features: string) => unknown;
  // Runs once the order is saved, before WhatsApp opens. Failures are ignored: the order stands.
  afterSaved?: () => Promise<void>;
}
// Caller retains one idempotency key for retries, scopes it to the verified account,
// disables duplicate submits, and renders the returned fallback without claiming sent.
export async function submitSavedOrder(request: unknown, dependencies: HandoffDependencies) {
  if (!dependencies.isCurrent()) throw new Error('Your account changed. Please sign in again.');
  const response = await dependencies.createPendingOrder(request);
  if (!dependencies.isCurrent()) throw new Error('Your account changed. Review orders after signing in again.');
  const draft = savedOrderDraft(response);
  if (dependencies.afterSaved) { try { await dependencies.afterSaved(); } catch { /* cart can be emptied by hand */ } }
  let opened = false;
  try { if (draft.url) opened = Boolean(dependencies.open(draft.url, '_blank', 'noopener,noreferrer')); }
  catch { /* Saved order remains valid; caller always offers the fallback link. */ }
  return { ...draft, opened, notice: draft.url
    ? 'Order saved. Nothing has been sent. Review and send the message in WhatsApp.'
    : 'Order saved. Nothing has been sent. The message is too long for a link; contact the store with your saved order reference.' };
}
