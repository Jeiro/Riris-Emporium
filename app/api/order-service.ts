import { checkRateLimit } from '@vercel/firewall';
import { createOrderApi } from '../../server/src/orderApi.ts';
import { createSupabaseAuthenticator } from '../../server/src/supabaseAuth.ts';
import { createSupabaseOrderApplication } from '../../server/src/supabaseOrders.ts';
import { validateStagingEnvironment } from '../../server/src/stagingConfig.ts';

const unavailable = () => Response.json({ error: 'UNAVAILABLE', message: 'Order services are unavailable.' },
  { status: 503, headers: { 'Cache-Control': 'no-store' } });

// This entry point is exclusive to an explicitly enabled Vercel preview.
export async function handlePreviewOrders(request: Request, env: NodeJS.ProcessEnv,
  limit: typeof checkRateLimit = checkRateLimit, transport: typeof fetch = fetch) {
  const origin = env.RIRIS_STORE_ORIGIN;
  const environment = {
    APP_ENV: env.APP_ENV,
    SUPABASE_URL: env.SUPABASE_URL,
    EXPECTED_SUPABASE_PROJECT_REF: env.EXPECTED_SUPABASE_PROJECT_REF,
    SUPABASE_PUBLISHABLE_KEY: env.SUPABASE_PUBLISHABLE_KEY,
  };
  if (env.VERCEL_ENV !== 'preview' || env.NODE_ENV !== 'production' || env.RIRIS_PREVIEW_ORDERS !== 'true'
    || environment.APP_ENV !== 'staging' || environment.EXPECTED_SUPABASE_PROJECT_REF !== 'vzrixfhcicogwgvlwrhi'
    || validateStagingEnvironment(environment).length || !origin || !origin.startsWith('https://')) return unavailable();
  const url = new URL(request.url);
  if (url.origin !== origin) return unavailable();
  const route = url.searchParams.get('route') || '';
  // Same-origin browsers can omit Origin on GET. Mutations still require it.
  const readOrigin = request.method === 'GET' && request.headers.get('sec-fetch-site') === 'same-origin'
    ? origin : undefined;
  const ingress = request.headers.get('x-real-ip') || '';
  // Supply only the verified host and ingress identity to the firewall service.
  const limiterHeaders = new Headers({ host: url.host, 'x-real-ip': ingress, 'x-forwarded-for': ingress });
  const protection = request.headers.get('cookie')?.split(';').map(value => value.trim())
    .find(value => value.startsWith('_vercel_jwt='));
  if (protection) limiterHeaders.set('cookie', protection);
  const api = createOrderApi({
    enabled: true, environment, allowedOrigins: [origin],
    authenticate: createSupabaseAuthenticator(environment, transport),
    application: createSupabaseOrderApplication(environment, transport),
    async consumeLimit(key, bucket) {
      const result = await limit('riris-orders', { headers: limiterHeaders, rateLimitKey: `${bucket}:${key}`, timeout: 1500 });
      if (result.error === 'blocked') return false;
      if (result.error) throw new Error('Rate limiter unavailable');
      return !result.rateLimited;
    },
  });
  return api(request, { ingressKey: ingress, route, readOrigin });
}

export default { fetch: (request: Request) => handlePreviewOrders(request, process.env) };
