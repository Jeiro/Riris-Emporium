import { supabase } from '../lib/supabase';
import { verifiedSession } from '../lib/verifiedSession';
import { savedOrderEnvironment } from '../lib/savedOrderEnvironment';
import type { AdminOrder } from '../../../server/src/supabaseOrders';

export const savedOrderConfig = savedOrderEnvironment({
  VITE_SAVED_ORDER_CHECKOUT: import.meta.env.VITE_SAVED_ORDER_CHECKOUT,
  VITE_APP_ENV: import.meta.env.VITE_APP_ENV,
  VITE_DEPLOYMENT_CONTEXT: import.meta.env.VITE_DEPLOYMENT_CONTEXT,
  VITE_EXPECTED_SUPABASE_PROJECT_REF: import.meta.env.VITE_EXPECTED_SUPABASE_PROJECT_REF,
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  VITE_ORDER_API_URL: import.meta.env.VITE_ORDER_API_URL,
}, import.meta.env.MODE);
async function call<T>(path: string, body?: unknown): Promise<T> {
  if (!savedOrderConfig.enabled) throw new Error('Saved-order services are not enabled in this environment.');
  const owner = verifiedSession.getState().userId;
  const { data, error } = await supabase.auth.getSession();
  if (!owner || error || data.session?.user.id !== owner) throw new Error('Please sign in again.');
  const endpoint = savedOrderConfig.apiUrl
    ? savedOrderConfig.apiUrl + path
    : '/api/order-service?' + new URLSearchParams({ route: path });
  const response = await fetch(endpoint, { method: body === undefined ? 'GET' : 'POST',
    credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(25000),
    headers: { Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  if (verifiedSession.getState().userId !== owner) throw new Error('Your account changed. Sign in and review orders.');
  const result = await response.json();
  if (!response.ok) throw new Error(typeof result.message === 'string' ? result.message : 'The operation could not be confirmed. Retry with the same request key.');
  return result as T;
}
export const savedOrderService = {
  create: (request: unknown) => call<unknown>('/api/orders', request),
  listAdmin: () => call<AdminOrder[]>('/api/admin/orders'),
  quote: (request: unknown) => call<unknown>('/api/orders/quote', request),
  verifyPayment: (request: unknown) => call<unknown>('/api/orders/verify-payment', request),
  history: (id: string) => call<Record<string, unknown>[]>(`/api/admin/orders/${id}/history`),
  revenue: () => call<{ verifiedRevenueMinor: number; paymentCount: number }>('/api/admin/revenue'),
};
