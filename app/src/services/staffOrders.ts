import { supabase } from '../lib/supabase';
import type { User } from '../types';
import { mainStore } from '../lib/mainStore';
import { cancelErrorMessage } from '../lib/orderCancellation';
import type { AdminOrder } from '../../../server/src/supabaseOrders';

export async function accountRole(owner: string, legacyRole: User['role']): Promise<User['role']> {
  if (!mainStore) return legacyRole;
  const {data} = await supabase.auth.getSession();
  if (data.session?.user.id !== owner) return 'customer';
  const staff = await supabase.rpc('riris_current_staff')
    .setHeader('Authorization','Bearer ' + data.session.access_token).abortSignal(AbortSignal.timeout(8000));
  return !staff.error && staff.data === true ? 'admin' : 'customer';
}

// Cancel/hide: same session checks as staffRpc, with cancel-specific messages.
async function orderCommand(name: 'riris_cancel_order' | 'riris_hide_order', request: Record<string, unknown>): Promise<unknown> {
  const {data} = await supabase.auth.getSession();
  if (!mainStore || !data.session) throw new Error('Sign in to the store again.');
  const owner = data.session.user.id;
  const result = await supabase.rpc(name, { request })
    .setHeader('Authorization','Bearer ' + data.session.access_token).abortSignal(AbortSignal.timeout(20000));
  if ((await supabase.auth.getSession()).data.session?.user.id !== owner) throw new Error('Your account changed. Reload your orders.');
  if (result.error) {
    if (result.error.code === '42501') throw new Error('Verified store staff access is required.');
    throw new Error(cancelErrorMessage(result.error.message));
  }
  return result.data;
}

async function staffRpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const {data} = await supabase.auth.getSession();
  if (!mainStore || !data.session) throw new Error('Sign in to the store again.');
  const owner = data.session.user.id;
  const result = await supabase.rpc(name,args)
    .setHeader('Authorization','Bearer ' + data.session.access_token).abortSignal(AbortSignal.timeout(20000));
  if ((await supabase.auth.getSession()).data.session?.user.id !== owner) throw new Error('Your account changed. Reload your orders.');
  if (result.error) {
    if (result.error.message === 'PRODUCT_UNAVAILABLE') throw new Error('There is insufficient stock to start processing this order.');
    if (result.error.code === '42501') throw new Error('Verified store staff access is required.');
    if (result.error.message === 'CONFLICT') throw new Error('This order changed. Refresh it and review the latest quote.');
    if (result.error.message === 'AMOUNT_MISMATCH') throw new Error('The bank credit must match the confirmed quote.');
    throw new Error('Could not confirm the operation. Refresh the order before retrying.');
  }
  return result.data as T;
}
export const mainStaffOrders = {
  advance: (id: string, previousStatus: string) => staffRpc<string>('riris_advance_fulfillment',{requested_order:id, previous_status:previousStatus}),
  listAdmin: () => staffRpc<AdminOrder[]>('riris_staff_orders'),
  revenue: () => staffRpc<{verifiedRevenueMinor:number; paymentCount:number}>('riris_staff_revenue'),
  quote: (request: unknown) => staffRpc('riris_confirm_delivery_quote',{ request }),
  verifyPayment: (request: unknown) => staffRpc('riris_verify_bank_payment',{ request }),
  cancel: (orderId: string, expectedRevision: number, reason: string, idempotencyKey: string) =>
    orderCommand('riris_cancel_order', { orderId, expectedRevision, idempotencyKey, reason }),
  hide: (orderId: string, expectedRevision: number, idempotencyKey: string) =>
    orderCommand('riris_hide_order', { orderId, expectedRevision, idempotencyKey }),
  history: (id: string) => staffRpc<Record<string, unknown>[]>('riris_admin_order_history',{ requested_order_id:id }),
};
