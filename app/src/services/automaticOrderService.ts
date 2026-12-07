import { supabase } from '../lib/supabase';
import { automaticOrderReceipt } from '../lib/automaticCheckout';
import { verifiedSession } from '../lib/verifiedSession';

import { automaticCheckout } from '../lib/mainStore';
export { automaticCheckout, mainStore } from '../lib/mainStore';

export async function placeAutomaticOrder(request: unknown, owner: string, consent: boolean) {
  if (!automaticCheckout || !consent) throw new Error('WhatsApp checkout is unavailable.');
  const {data:session} = await supabase.auth.getSession();
  if (session.session?.user.id !== owner || verifiedSession.getState().userId !== owner) throw new Error('Please sign in again.');
  const {data,error} = await supabase.rpc('riris_place_whatsapp_order',{request,contact_consent:consent})
    .setHeader('Authorization','Bearer ' + session.session.access_token).abortSignal(AbortSignal.timeout(20000));
  if (verifiedSession.getState().userId !== owner) throw new Error('Your account changed. Please sign in again.');
  if (error) {
    if (error.message.includes('UNAVAILABLE')) throw new Error('Checkout is currently closed.');
    if (error.message.includes('PRODUCT_UNAVAILABLE')) throw new Error('An item is unavailable. Please review your cart.');
    if (error.message.includes('RATE_LIMITED')) throw new Error('Please wait before placing another order.');
    throw new Error('Could not confirm your order. Retry with the same details.');
  }
  return automaticOrderReceipt(data);
}
