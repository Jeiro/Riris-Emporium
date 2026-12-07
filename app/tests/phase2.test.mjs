import test from 'node:test';
import assert from 'node:assert/strict';
import { createOrderApplication } from '../../server/src/orders.ts';
import { savedOrderDraft, submitSavedOrder } from '../src/lib/savedOrderCheckout.ts';
import { validatePublicConfig } from '../src/lib/publicConfig.ts';
import { fixture, request, verification, confirmedOrder, ownerA, ownerB, admin, productId, key } from './fixtures/orderRepository.mjs';
const code = expected => error => error.code === expected;
const environment = { VITE_APP_ENV: 'staging', VITE_EXPECTED_SUPABASE_PROJECT_REF: 'abcdefghijklmnopqrst',
  VITE_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co', VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY: 'sb_publishable_synthetic' };

test('staging and preview reject production references, inherited scopes and missing project pins in optimized builds', () => {
  assert.deepEqual(validatePublicConfig(environment, false, 'staging').issues, []);
  for (const context of ['staging','preview','isolated']) {
    for (const overrides of [{ VITE_SUPABASE_URL: 'https://zsbsvlizuisbjnbtyezq.supabase.co' },
      { VITE_APP_ENV: 'production' }, { VITE_APP_ENV: '' }, { VITE_EXPECTED_SUPABASE_PROJECT_REF: '' },
      { VITE_SUPABASE_URL: 'https://proxy.invalid' }, { VITE_CLERK_PUBLISHABLE_KEY: 'pk_live_synthetic' }]) {
      assert.ok(validatePublicConfig({ ...environment,...overrides }, false,context).issues.length);
    }
  }
  assert.ok(validatePublicConfig({ ...environment,VITE_APP_ENV:'production',VITE_DEPLOYMENT_CONTEXT:'preview' },false,'production').issues.length);
});
test('legacy production config remains compatible; explicit nonproduction guards cannot be bypassed by production mode', () => {
  const legacy = { VITE_SUPABASE_URL: 'https://zsbsvlizuisbjnbtyezq.supabase.co', VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY:'sb_publishable_synthetic' };
  assert.deepEqual(validatePublicConfig(legacy,false,'production').issues,[]);
  assert.ok(validatePublicConfig({...legacy,VITE_APP_ENV:'staging'},false,'production').issues.length);
});
test('unconfigured backend and unverified identity cannot create orders', async () => {
  await assert.rejects(createOrderApplication().createPendingOrder('A',request()),code('UNAVAILABLE'));
  const f=fixture();
  await assert.rejects(f.app.createPendingOrder('forged-admin',request()),code('UNAUTHENTICATED'));
  assert.equal(f.state().orders.size,0);
});
test('server catalog prices produce pending header, items, reference and creation audit atomically', async () => {
  const f=fixture();const order=await f.app.createPendingOrder('A',request());
  assert.equal(order.subtotalMinor,250100);assert.equal(order.totalMinor,null);
  assert.equal(order.paymentStatus,'pending');assert.equal(order.fulfillmentStatus,'pending');
  assert.equal(order.quoteStatus,'awaiting_delivery_quote');assert.equal(order.deliveryMinor,null);
  assert.equal(order.reference,`RE-${order.id.toUpperCase()}`);
  const stored=f.state().orders.get(order.id);
  assert.equal(stored.ownerId,ownerA);assert.equal(stored.items.length,1);assert.equal(stored.verifiedBy,null);
  assert.equal(f.state().events[0].action,'order.created');
  assert.equal(f.state().events[0].toPaymentStatus,'pending');assert.ok(!JSON.stringify(f.state().events).includes('buyer@example.invalid'));
  for(const field of ['ownerId','verifiedBy','requestHash','idempotencyKey','createdAt']) assert.equal(field in order,false);
});
test('browser amounts, roles and owner fields are rejected, never trusted', async () => {
  const f=fixture();
  for(const extra of [{totalMinor:1},{paymentStatus:'paid'},{ownerId:ownerB},{role:'admin'}]) await assert.rejects(f.app.createPendingOrder('A',{...request(),...extra}),code('INVALID_REQUEST'));
  await assert.rejects(f.app.createPendingOrder('A',{...request(),items:[{productId,quantity:2,price:0}]}),code('INVALID_REQUEST'));
  assert.equal(f.state().orders.size,0);
});
test('invalid quantities, products, availability and prices fail before writes', async () => {
  for(const quantity of [0,-1,0.5,10000,'2',NaN]) {
    const f=fixture();await assert.rejects(f.app.createPendingOrder('A',{...request(),items:[{productId,quantity}]}));assert.equal(f.state().orders.size,0);
  }
  for(const edit of [p=>p.stock=1,p=>p.available=false,p=>p.unitAmountMinor=-1,p=>p.unitAmountMinor=0.5,p=>p.stock=NaN]) {
    const f=fixture();edit(f.state().products[0]);await assert.rejects(f.app.createPendingOrder('A',request()));assert.equal(f.state().orders.size,0);
  }
  const f=fixture();f.state().products=[];await assert.rejects(f.app.createPendingOrder('A',request()),code('PRODUCT_UNAVAILABLE'));
});
test('customer input is bounded and private data is never echoed in error messages', async () => {
  for(const fields of [{firstName:''},{email:'private-invalid'},{phone:'abc'},{address:'x'.repeat(301)},{city:'line\nbreak'}]) {
    const f=fixture();await assert.rejects(f.app.createPendingOrder('A',{...request(),customer:{...request().customer,...fields}}),e=>e.code==='INVALID_REQUEST'&&!e.message.includes('private-invalid'));
    assert.equal(f.state().orders.size,0);
  }
});
test('duplicate lines normalize and concurrent submissions share one saved order', async () => {
  const f=fixture();const input={...request(),items:[{productId,quantity:1},{productId,quantity:1}]};
  const [a,b]=await Promise.all([f.app.createPendingOrder('A',input),f.app.createPendingOrder('A',request())]);
  assert.equal(a.id,b.id);assert.equal(f.state().orders.size,1);assert.equal(f.state().events.length,1);
  f.state().products[0].unitAmountMinor=999;
  assert.deepEqual(await f.app.createPendingOrder('A',request()),a);
});
test('idempotency is scoped to account and rejects reuse with changed intent', async () => {
  const f=fixture();const a=await f.app.createPendingOrder('A',request());
  await assert.rejects(f.app.createPendingOrder('A',{...request(),items:[{productId,quantity:3}]}),code('CONFLICT'));
  const b=await f.app.createPendingOrder('B',request());assert.notEqual(a.id,b.id);
  assert.equal(f.state().orders.size,2);
});
test('read, header, items, audit and commit failures do not leave partial orders or leak SQL errors', async () => {
  for(const stage of ['read','header','items','audit','commit']) {
    const f=fixture();f.controls.fail=stage;
    await assert.rejects(f.app.createPendingOrder('A',request()),e=>e.code==='UNAVAILABLE'&&!e.message.includes('private contact'));
    assert.equal(f.state().orders.size,0);assert.equal(f.state().events.length,0);
    f.controls.fail='';await f.app.createPendingOrder('A',request());assert.equal(f.state().orders.size,1);
  }
});
test('customer receipts are owner-scoped and foreign/nonexistent orders are indistinguishable', async () => {
  const f=fixture();const order=await f.app.createPendingOrder('A',request());
  assert.deepEqual(await f.app.readPendingOrder('A',order.id),order);
  for(const id of [order.id,key]) await assert.rejects(f.app.readPendingOrder('B',id),code('NOT_FOUND'));
});
test('customers and revoked admins cannot verify payments, including retries', async () => {
  const f=fixture();
  const order=await confirmedOrder(f);
  for(const token of ['A','B']) await assert.rejects(f.app.verifyManualPayment(token,verification(order)),code('FORBIDDEN'));
  await f.app.verifyManualPayment('ADMIN',verification(order));f.controls.adminAllowed=false;
  await assert.rejects(f.app.verifyManualPayment('ADMIN',verification(order)),code('FORBIDDEN'));
});
test('authorized manual bank verification records actor/time/reference without changing fulfillment', async () => {
  const f=fixture();
  const order=await confirmedOrder(f,250000);assert.equal(order.totalMinor,500100);
  const [a,b]=await Promise.all([f.app.verifyManualPayment('ADMIN',verification(order)),f.app.verifyManualPayment('ADMIN',verification(order))]);
  assert.deepEqual(a,b);
  const saved=f.state().orders.get(order.id);assert.equal(saved.paymentStatus,'paid');assert.equal(saved.fulfillmentStatus,'pending');
  assert.equal(saved.verifiedBy,admin);assert.ok(saved.verifiedAt);assert.equal(saved.revision,3);
  assert.equal(f.state().events.length,3);assert.equal(f.state().events[2].transactionReference,'SYNTHETIC-BANK-REFERENCE');
  assert.equal(f.state().events[2].fromPaymentStatus,'pending');assert.equal(f.state().events[2].toPaymentStatus,'paid');
});
test('estimated totals, cancelled orders, re-verification and stale revisions reject invalid transitions', async () => {
  const f=fixture();const order=await f.app.createPendingOrder('A',request());
  await assert.rejects(f.app.verifyManualPayment('ADMIN',verification(order)),code('INVALID_TRANSITION'));
  const final=await confirmedOrder(f);
  const saved=f.state().orders.get(order.id);saved.fulfillmentStatus='cancelled';
  await assert.rejects(f.app.verifyManualPayment('ADMIN',verification(final)),code('INVALID_TRANSITION'));
  saved.fulfillmentStatus='pending';
  await assert.rejects(f.app.verifyManualPayment('ADMIN',verification(final,{expectedRevision:9})),code('CONFLICT'));
  await f.app.verifyManualPayment('ADMIN',verification(final));
  await assert.rejects(f.app.verifyManualPayment('ADMIN',verification(final,{idempotencyKey:key})),code('INVALID_TRANSITION'));
});
test('incorrect amount, currency, screenshot claims or missing bank attestation cannot verify payment', async () => {
  const f=fixture();
  const order=await confirmedOrder(f);
  for(const change of [{amountMinor:1},{currency:'USD'},{bankCreditConfirmed:false},{screenshot:'proof'},{paymentStatus:'paid'}]) {
    await assert.rejects(f.app.verifyManualPayment('ADMIN',verification(order,change)));
  }
  assert.equal(f.state().orders.get(order.id).paymentStatus,'pending');
  f.state().orders.get(order.id).currency='USD';
  await assert.rejects(f.app.verifyManualPayment('ADMIN',verification(order)),code('INVALID_TRANSITION'));
});
test('payment/audit/commit failure rolls back verification and retry can safely succeed', async () => {
  for(const stage of ['payment','audit','commit']) {
    const f=fixture();
    const order=await confirmedOrder(f);f.controls.fail=stage;
    await assert.rejects(f.app.verifyManualPayment('ADMIN',verification(order)),code('UNAVAILABLE'));
    assert.equal(f.state().orders.get(order.id).paymentStatus,'pending');assert.equal(f.state().events.length,2);
    f.controls.fail='';await f.app.verifyManualPayment('ADMIN',verification(order));
    await assert.rejects(f.app.verifyManualPayment('ADMIN',verification(order,{transactionReference:'changed'})),code('CONFLICT'));
  }
});
test('WhatsApp opens only after commit, uses saved reference/prices and never changes cart/form', async () => {
  const f=fixture();const input=request();const snapshot=structuredClone(input);let opened;
  const result=await submitSavedOrder(input,{isCurrent:()=>true,createPendingOrder:r=>f.app.createPendingOrder('A',r),open:(url,target,features)=>{
    assert.equal(f.state().orders.size,1);opened={url,target,features};return {};
  }});
  assert.ok(decodeURIComponent(opened.url).includes(result.receipt.reference));assert.equal(opened.target,'_blank');assert.equal(opened.features,'noopener,noreferrer');
  assert.ok(result.notice.includes('Nothing has been sent'));assert.deepEqual(input,snapshot);
});
test('failed creation or account switch cannot open WhatsApp; saved order survives popup failure', async () => {
  let opens=0;const f=fixture();const dep={isCurrent:()=>true,createPendingOrder:r=>f.app.createPendingOrder('A',r),open:()=>{opens++;throw new Error('blocked');}};
  f.controls.fail='commit';await assert.rejects(submitSavedOrder(request(),dep));assert.equal(opens,0);
  f.controls.fail='';const result=await submitSavedOrder(request(),dep);assert.equal(result.opened,false);assert.ok(result.url);assert.equal(f.state().orders.size,1);
  let current=true;const pending=submitSavedOrder(request(),{...dep,isCurrent:()=>current,createPendingOrder:async()=>{current=false;return result.receipt;}});
  await assert.rejects(pending,/account changed/);assert.equal(opens,1);
});
test('malformed saved responses and payment-success payloads cannot become WhatsApp drafts', async () => {
  const f=fixture();const order=await f.app.createPendingOrder('A',request());
  for(const change of [{reference:'fake'},{totalMinor:1},{paymentStatus:'paid'},{items:[]},{customer:{}}]) assert.throws(()=>savedOrderDraft({...order,...change}));
  assert.ok(!savedOrderDraft({...order,privateAudit:'secret'}).message.includes('secret'));
});
test('long WhatsApp message preserves the saved reference without opening or truncating', async () => {
  const f=fixture();const order=await f.app.createPendingOrder('A',request());
  const items=Array.from({length:60},(_,i)=>({...order.items[0],productId:`00000000-0000-4000-8000-${String(i+10).padStart(12,'0')}`,name:'Long product '.repeat(12)}));
  const response={...order,items,subtotalMinor:order.subtotalMinor*60,totalMinor:null};
  let opens=0;const result=await submitSavedOrder(request(),{isCurrent:()=>true,createPendingOrder:async()=>response,open:()=>{opens++;}});
  assert.equal(result.url,null);assert.equal(result.receipt.reference,order.reference);assert.ok(result.message.includes('60. Long product'));assert.equal(opens,0);
});
