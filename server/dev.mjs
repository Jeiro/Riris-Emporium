// Local integration host only. Never deploy this single-process limiter.
import http from 'node:http';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createOrderApi } from './src/orderApi.ts';
import { createSupabaseAuthenticator } from './src/supabaseAuth.ts';
import { createSupabaseOrderApplication } from './src/supabaseOrders.ts';
import { validateStagingEnvironment } from './src/stagingConfig.ts';

process.loadEnvFile(fileURLToPath(new URL('./.env.staging.local', import.meta.url)));
const env = Object.fromEntries(['APP_ENV','SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','EXPECTED_SUPABASE_PROJECT_REF']
  .map(name => [name, process.env[name]]));
if (env.APP_ENV !== 'development' || env.EXPECTED_SUPABASE_PROJECT_REF !== 'vzrixfhcicogwgvlwrhi'
  || validateStagingEnvironment(env).length || process.env.RIRIS_DEV_ORDER_API !== '1') {
  throw new Error('Explicit isolated development API configuration is required.');
}
const origins = (process.env.RIRIS_LOCAL_ORIGINS || 'http://127.0.0.1:5173').split(',');
if (!origins.every(value => /^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(value))) throw new Error('Only loopback development origins are allowed.');
const buckets = new Map();
const consumeLimit = async (key, bucket) => {
  const now = Date.now(), id = `${bucket}:${key}`;
  for (const [id, entry] of buckets) if (entry.until <= now) buckets.delete(id);
  const entry = buckets.get(id) || { count: 0, until: now + 60000 };
  if (!buckets.has(id) && buckets.size >= 4096) return false;
  entry.count++; buckets.set(id, entry);
  return entry.count <= (bucket === 'ingress' ? 180 : 90);
};
const api = createOrderApi({ enabled: true, environment: env, allowedOrigins: origins, consumeLimit,
  authenticate: createSupabaseAuthenticator(env), application: createSupabaseOrderApplication(env) });
let active = 0;
const server = http.createServer(async (req, res) => {
  if (++active > 64) { active--; res.writeHead(503); res.end(); return; }
  try {
    const request = new Request(`http://127.0.0.1:5181${req.url}`, { method: req.method,
      headers: req.headers, ...(['GET','HEAD'].includes(req.method) ? {} : { body: Readable.toWeb(req), duplex: 'half' }) });
    const response = await api(request, { ingressKey: req.socket.remoteAddress || '' });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch { res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end('{"error":"UNAVAILABLE"}'); }
  finally { active--; }
});
server.requestTimeout = 10000;
server.headersTimeout = 10000;
server.keepAliveTimeout = 5000;
server.listen(5181, '127.0.0.1', () => console.log('Development order API: http://127.0.0.1:5181'));
