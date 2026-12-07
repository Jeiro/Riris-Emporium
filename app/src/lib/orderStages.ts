export interface OrderLifecycle {
  quoteStatus: 'awaiting_delivery_quote' | 'confirmed';
  paymentStatus: 'pending' | 'paid';
  fulfillmentStatus: 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
}

// A display projection of verified saved state, not a combined database status.
// It does not assert that WhatsApp was sent/delivered or that money was received
// unless the trusted payment state explicitly records verification.
export function orderStages(order: OrderLifecycle) {
  const labels = ['Order received', 'Awaiting delivery quote', 'Final amount confirmed',
    'Awaiting payment verification', 'Payment confirmed', 'Processing', 'Shipped', 'Delivered'];
  if (!['awaiting_delivery_quote', 'confirmed'].includes(order.quoteStatus)
    || !['pending', 'paid'].includes(order.paymentStatus)
    || !['pending', 'processing', 'shipped', 'delivered', 'cancelled'].includes(order.fulfillmentStatus)
    || (order.paymentStatus === 'paid' && order.quoteStatus !== 'confirmed')
    || (['processing', 'shipped', 'delivered'].includes(order.fulfillmentStatus) && order.paymentStatus !== 'paid')) {
    throw new Error('The order status could not be confirmed.');
  }
  if (order.fulfillmentStatus === 'cancelled') return [{ label: 'Order cancelled', state: 'current' as const }];
  const current = order.quoteStatus === 'awaiting_delivery_quote' ? 1
    : order.paymentStatus === 'pending' ? 3
    : order.fulfillmentStatus === 'pending' ? 4
    : order.fulfillmentStatus === 'processing' ? 5 : order.fulfillmentStatus === 'shipped' ? 6 : 7;
  return labels.map((label, index) => ({ label,
    state: index < current ? 'complete' as const : index === current ? 'current' as const : 'upcoming' as const }));
}
