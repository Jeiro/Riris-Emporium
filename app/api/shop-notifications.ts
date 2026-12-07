import { timingSafeEqual, createHash } from 'node:crypto';
import { dispatchShopNotifications } from '../../server/src/shopNotification.ts';

export default { async fetch(request: Request) {
  const secret = process.env.RIRIS_DISPATCH_SECRET;
  const digest = (value: string) => createHash('sha256').update(value).digest();
  if (request.method !== 'POST' || !secret || secret.length < 32 ||
      !timingSafeEqual(digest(request.headers.get('authorization') || ''),digest('Bearer ' + secret))) {
    return new Response(null,{status:403});
  }
  try {
    await dispatchShopNotifications(process.env);
    return new Response(null,{status:204});
  } catch { return new Response(null,{status:503}); }
} };
