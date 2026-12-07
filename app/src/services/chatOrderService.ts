import { supabase } from '../lib/supabase';
import { verifiedSession } from '../lib/verifiedSession';
import { mainStore } from '../lib/mainStore';

export async function placeChatOrder(request: unknown, owner: string) {
  const {data} = await supabase.auth.getSession();
  if (!mainStore || data.session?.user.id !== owner || verifiedSession.getState().userId !== owner) throw new Error('Please sign in again.');
  const {data: receipt,error} = await supabase.rpc('riris_place_chat_order',{request})
    .setHeader('Authorization','Bearer ' + data.session.access_token).abortSignal(AbortSignal.timeout(20000));
  if (error) {
    if (error.message === 'PRODUCT_UNAVAILABLE') throw new Error('An item is unavailable. Please review your cart.');
    if (error.message === 'RATE_LIMITED') throw new Error('Please wait before starting another order.');
    if (error.message === 'UNAVAILABLE') throw new Error('Checkout is currently closed.');
    throw new Error('Could not confirm your order. Please retry with the same details.');
  }
  return receipt;
}
