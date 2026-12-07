interface ShopOrder {
  claim: string;
  part: number;
  reference: string;
  customer: { firstName: string; lastName: string; phone: string; address: string; city: string; state: string; zipCode: string };
  items: {name: string; quantity: number; lineAmountMinor: number}[];
  subtotalMinor: number;
}
const amount = (minor: number) => '₦' + (minor / 100).toLocaleString('en-NG', {minimumFractionDigits: 2, maximumFractionDigits: 2});
export function notificationParts(order: ShopOrder) {
  const c = order.customer;
  const lines = [
    'Customer: ' + [c.firstName,c.lastName].filter(Boolean).join(' '),
    'Contact on WhatsApp: https://wa.me/' + c.phone.replace(/^\+/, ''),
    'Deliver to: ' + [c.address,c.city,c.state,c.zipCode].filter(Boolean).join(', '),
    ...order.items.map((item,index) => (index+1) + '. ' + item.name + ' × ' + item.quantity + ' = ' + amount(item.lineAmountMinor)),
    'Goods subtotal: ' + amount(order.subtotalMinor),
    'Contact the customer with the delivery fee, final total and bank account details.',
  ];
  const parts: string[] = [];
  for (const line of lines) {
    const clean = line.replace(/\s+/gu,' ').trim();
    const last = parts.length - 1;
    if (last >= 0 && parts[last].length + clean.length + 3 <= 700) {
      parts[last] += ' | ' + clean;
      continue;
    }
    let segment = '';
    for (const character of clean) {
      if (segment.length + character.length > 700) {
        parts.push(segment);
        segment = '';
      }
      segment += character;
    }
    if (segment) parts.push(segment);
  }
  return parts;
}

export interface SenderConfig { phoneId: string; token: string; version: string; template: string; language: string }
type SendResult = {outcome: 'next'|'accepted'|'retry'|'review'; message_id: string|null};
export async function sendShopPart(order: ShopOrder, config: SenderConfig, transport: typeof fetch): Promise<SendResult> {
  const review: SendResult = {outcome:'review',message_id:null};
  try {
    const parts = notificationParts(order);
    if (!Number.isInteger(order.part) || !parts[order.part-1]) return review;
    const parameters = [order.reference,order.part + '/' + parts.length,parts[order.part-1]].map(text => ({type:'text',text}));
    const response = await transport('https://graph.facebook.com/' + config.version + '/' + config.phoneId + '/messages', {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(7000),
      headers:{Authorization:'Bearer ' + config.token,'Content-Type':'application/json'},
      body:JSON.stringify({messaging_product:'whatsapp',to:'2348072105878',type:'template',
        template:{name:config.template,language:{code:config.language},components:[{type:'body',parameters}]}}),
    });
    if (response.status === 429) return {outcome:'retry',message_id:null};
    const data = await response.json() as {error?: {code: number}; messages?: {id: string}[]};
    if (!response.ok) {
      if ([130429,131056].includes(data?.error?.code ?? 0)) return {outcome:'retry',message_id:null};
      return review;
    }
    const id = data?.messages?.[0]?.id;
    if (typeof id !== 'string' || !id || id.length > 512) return review;
    return {outcome:order.part === parts.length ? 'accepted' : 'next',message_id:id};
  } catch { return review; }
}

export async function dispatchShopNotifications(env: Record<string,string|undefined>, transport: typeof fetch = fetch) {
  const { SUPABASE_URL:database, RIRIS_WORKER_SUPABASE_KEY:key, WHATSAPP_PHONE_NUMBER_ID:phoneId,
    WHATSAPP_ACCESS_TOKEN:token, WHATSAPP_TEMPLATE_NAME:template, WHATSAPP_TEMPLATE_LANGUAGE:language,
    WHATSAPP_GRAPH_VERSION:version } = env;
  if (env.VERCEL_ENV !== 'production' || env.RIRIS_SHOP_NOTIFICATIONS !== 'true' ||
      database !== 'https://zsbsvlizuisbjnbtyezq.supabase.co' || !key || !key.startsWith('sb_secret_') ||
      !phoneId || !/^\d+$/.test(phoneId) || !token || !template || !/^[a-z0-9_]+$/.test(template) ||
      !language || !/^[a-z]{2,3}(_[A-Z]{2})?$/.test(language) || !version || !/^v\d+\.0$/.test(version)) throw new Error('Unconfigured');
  async function rpc(name: string, body: object) {
    const response = await transport(database + '/rest/v1/rpc/' + name, {method:'POST',redirect:'error',
      signal:AbortSignal.timeout(4000), headers:{apikey:key!,'Content-Type':'application/json'},body:JSON.stringify(body)});
    if (!response.ok) throw new Error('Queue unavailable');
    return response;
  }
  const job = await (await rpc('riris_claim_shop_notification',{})).json() as ShopOrder|null;
  if (!job) return;
  const result = await sendShopPart(job,{phoneId,token,template,language,version},transport);
  await rpc('riris_finish_shop_notification',{ticket:job.claim,...result});
}
