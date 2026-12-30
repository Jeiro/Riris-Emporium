// Rules for cancelling and hiding orders. The database enforces the same rules
// (riris_cancel_order / riris_hide_order); these decide which buttons to show.

export const CANCEL_REASONS = ['Customer changed mind', 'Item not available', 'Customer not reachable', 'Test order', 'Other'] as const;
export type CancelReason = typeof CANCEL_REASONS[number];

interface OrderState { paymentStatus?: string; fulfillmentStatus?: string }

// Unpaid and not yet processing. Paid orders are never cancelled on the site.
export function canCancel(order: OrderState): boolean {
  return order.paymentStatus === 'pending' && order.fulfillmentStatus === 'pending';
}

export function canHide(order: Pick<OrderState, 'fulfillmentStatus'>): boolean {
  return order.fulfillmentStatus === 'cancelled';
}

const MAX_REASON = 300;

export function staffCancelReason(choice: string, note: string): string {
  if (!(CANCEL_REASONS as readonly string[]).includes(choice)) throw new Error('Choose a reason for cancelling.');
  if (choice !== 'Other') return choice;
  const text = note.trim().replace(/\s+/g, ' ');
  if (!text) throw new Error('Add a short note for "Other".');
  return `Other: ${text}`.slice(0, MAX_REASON);
}

const MESSAGES: Record<string, string> = {
  INVALID_TRANSITION: 'This order can no longer be cancelled: it may have been paid or already cancelled. Refresh to see its latest status.',
  CONFLICT: 'This order changed. Refresh and try again.',
  NOT_FOUND: 'Order not found.',
};

export function cancelErrorMessage(code: string): string {
  return MESSAGES[code] ?? 'The order could not be updated. Refresh and try again.';
}

// One idempotency key per user action: a retry of the same action (after a timeout or a
// dropped reply) reuses its key, so the database replays the first result instead of
// refusing a second cancel. The action is identified by its signature (order, revision,
// reason); `done` forgets it after success.
export function attemptKeys() {
  const keys = new Map<string, string>();
  return {
    for(signature: string): string {
      let key = keys.get(signature);
      if (!key) { key = crypto.randomUUID(); keys.set(signature, key); }
      return key;
    },
    done(signature: string) { keys.delete(signature); },
  };
}
