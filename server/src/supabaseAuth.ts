import { OrderError } from './orders.ts';
import { validateStagingEnvironment } from './stagingConfig.ts';
import type { StagingEnvironment } from './stagingConfig.ts';

// Not wired to a listener. Calling the returned verifier contacts only the pinned
// nonproduction Auth endpoint. Tests always supply a synthetic fetch implementation.
export function createSupabaseAuthenticator(env: StagingEnvironment, transport: typeof fetch = fetch) {
  if (validateStagingEnvironment(env).length) throw new OrderError('UNAVAILABLE', 'Staging authentication is not configured.');
  const endpoint = `${env.SUPABASE_URL}/auth/v1/user`;
  const publicKey = env.SUPABASE_PUBLISHABLE_KEY!;
  return async (token: string): Promise<{ customerId: string } | null> => {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_.-]{1,16384}$/.test(token)) return null;
    try {
      // No cookies, redirects, persisted sessions, token decoding or browser roles.
      const response = await transport(endpoint, { method: 'GET', redirect: 'error', cache: 'no-store',
        headers: { apikey: publicKey, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(5000) });
      if (response.status === 401 || response.status === 403) return null;
      if (!response.ok) throw new Error('Auth unavailable');
      const user: unknown = await response.json();
      if (!user || typeof user !== 'object' || !('id' in user) || typeof user.id !== 'string'
        || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(user.id)
        || !('aud' in user) || user.aud !== 'authenticated'
        || ('is_anonymous' in user && user.is_anonymous === true)) return null;
      return { customerId: user.id.toLowerCase() };
    } catch {
      throw new OrderError('UNAVAILABLE', 'Authentication could not be verified. Please retry.');
    }
  };
}
