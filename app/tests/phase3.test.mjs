import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, request, verification, admin, ownerA } from './fixtures/orderRepository.mjs';
import { createOrderApi } from '../../server/src/orderApi.ts';
import { createSupabaseAuthenticator } from '../../server/src/supabaseAuth.ts';
import { savedOrderDraft } from '../src/lib/savedOrderCheckout.ts';
import { orderStages } from '../src/lib/orderStages.ts';
import { validateStagingEnvironment } from '../../server/src/stagingConfig.ts';
const environment = { APP_ENV:'staging', EXPECTED_SUPABASE_PROJECT_REF:'abcdefghijklmnopqrst', SUPABASE_URL:'https://abcdefghijklmnopqrst.supabase.co', SUPABASE_PUBLISHABLE_KEY:'sb_publishable_synthetic' };
const quoteKey='00000000-0000-4000-8000-000000000007';
const quote=(order,changes={})=>({orderId:order.id,expectedRevision:1,idempotencyKey:quoteKey,currency:'NGN',deliveryMinor:10000,customerInformed:true,reason:'Synthetic seller-approved charges',...changes});
const code = expected => error => error.code===expected;

test('server staging config rejects production, missing scope/key, URL aliases and privileged keys without network',()=>{
 assert.deepEqual(validateStagingEnvironment(environment),[]);
 for(const changes of [{APP_ENV:'production'},{APP_ENV:''},{SUPABASE_PUBLISHABLE_KEY:''},{SUPABASE_PUBLISHABLE_KEY:'sb_secret_synthetic'},{EXPECTED_SUPABASE_PROJECT_REF:'zsbsvlizuisbjnbtyezq',SUPABASE_URL:'https://zsbsvlizuisbjnbtyezq.supabase.co'},{SUPABASE_URL:'https://abcdefghijklmnopqrst.supabase.co./'},{SUPABASE_URL:'https://other.invalid'}]) {
  assert.ok(validateStagingEnvironment({...environment,...changes}).length);
  assert.throws(()=>createSupabaseAuthenticator({...environment,...changes},()=>assert.fail('Network forbidden')),code('UNAVAILABLE'));
 }
});
test('Auth verifier calls pinned user endpoint and ignores customer role metadata',async()=>{
 let calls=0;
 const auth=createSupabaseAuthenticator(environment,async(url,options)=>{
  calls++;assert.equal(url,environment.SUPABASE_URL+'/auth/v1/user');assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,'Bearer synthetic.token');
  return Response.json({id:ownerA,aud:'authenticated',user_metadata:{role:'admin'}});
 });
 assert.deepEqual(await auth('synthetic.token'),{customerId:ownerA});assert.deepEqual(await auth('synthetic.token'),{customerId:ownerA});assert.equal(calls,2);
 assert.equal(await auth('bad\ntoken'),null);assert.equal(calls,2);
});
test('Auth verifier rejects expired, anonymous, malformed and unavailable provider responses without leaking details',async()=>{
 for(const data of [{id:ownerA,aud:'authenticated',is_anonymous:true},{id:'user_clerk',aud:'authenticated'},{id:ownerA,aud:'service_role'},null]) {
  assert.equal(await createSupabaseAuthenticator(environment,async()=>Response.json(data))('token'),null);
 }
 for(const status of [401,403]) assert.equal(await createSupabaseAuthenticator(environment,async()=>new Response('private',{status}))('token'),null);
 for(const transport of [async()=>new Response('private',{status:500}),async()=>{throw new Error('private token');},async()=>new Response('not json')]) {
  await assert.rejects(createSupabaseAuthenticator(environment,transport)('token'),e=>e.code==='UNAVAILABLE'&&!e.message.includes('private'));
 }
});
test('final quote records explicit charges, preserved snapshot, revision and before/after history before payment',async()=>{
 const f=fixture(),order=await f.app.createPendingOrder('A',request());
 f.state().products[0].unitAmountMinor=999999;
 const result=await f.app.confirmFinalQuote('ADMIN',quote(order));
 assert.equal(result.totalMinor,260100);assert.equal(result.revision,2);assert.equal(result.quoteStatus,'confirmed');
 const saved=f.state().orders.get(order.id);assert.equal(saved.items[0].unitAmountMinor,125050);assert.equal(saved.ownerId,ownerA);
 const event=f.state().events.at(-1);assert.equal(event.actorId,admin);assert.equal(event.before.deliveryMinor,null);assert.equal(event.after.deliveryMinor,10000);assert.equal(event.before.revision,1);assert.equal(event.after.revision,2);
 await assert.rejects(f.app.verifyManualPayment('ADMIN',verification(saved,{expectedRevision:1})),code('CONFLICT'));
 await f.app.verifyManualPayment('ADMIN',verification(saved,{expectedRevision:2}));
 assert.equal(f.state().orders.get(order.id).paymentStatus,'paid');assert.equal(f.state().orders.get(order.id).fulfillmentStatus,'pending');
});
test('final quote denies customers, missing decisions, forged statuses, stale revisions and out-of-stock merchandise',async()=>{
 const f=fixture(),order=await f.app.createPendingOrder('A',request());
 await assert.rejects(f.app.confirmFinalQuote('A',quote(order)),code('FORBIDDEN'));
 for(const changes of [{deliveryMinor:undefined},{deliveryMinor:-1},{taxMinor:0},{discountMinor:0},{customerInformed:false},{currency:'USD'},{reason:''},{paymentStatus:'paid'},{expectedRevision:0}]) await assert.rejects(f.app.confirmFinalQuote('ADMIN',quote(order,changes)),code('INVALID_REQUEST'));
 await assert.rejects(f.app.confirmFinalQuote('ADMIN',quote(order,{expectedRevision:2})),code('CONFLICT'));
 f.state().products[0].stock=1;
 await assert.rejects(f.app.confirmFinalQuote('ADMIN',quote(order)),code('PRODUCT_UNAVAILABLE'));
 assert.equal(f.state().events.length,1);assert.equal(f.state().orders.get(order.id).revision,1);
});
test('quote retries are idempotent; changed intents, later revisions and revoked admins are denied',async()=>{
 const f=fixture(),order=await f.app.createPendingOrder('A',request()),input=quote(order);
 const results=await Promise.all([f.app.confirmFinalQuote('ADMIN',input),f.app.confirmFinalQuote('ADMIN',input)]);
 assert.deepEqual(results[0],results[1]);assert.equal(f.state().events.length,2);
 // JSONB object key order is not stable across database serialization.
 const event=f.state().events.at(-1);event.after=Object.fromEntries(Object.entries(event.after).reverse());
 assert.deepEqual(await f.app.confirmFinalQuote('ADMIN',input),results[0]);
 await assert.rejects(f.app.confirmFinalQuote('ADMIN',{...input,deliveryMinor:1}),code('CONFLICT'));
 f.controls.adminAllowed=false;await assert.rejects(f.app.confirmFinalQuote('ADMIN',input),code('FORBIDDEN'));f.controls.adminAllowed=true;
 await f.app.confirmFinalQuote('ADMIN',quote(order,{expectedRevision:2,idempotencyKey:crypto.randomUUID(),deliveryMinor:20000}));
 await assert.rejects(f.app.confirmFinalQuote('ADMIN',input),code('ORDER_CHANGED'));
 assert.equal(f.state().events.length,3);
});
test('quote write/audit/commit failures roll back every quote change in synthetic transaction contract',async()=>{
 for(const fail of ['quote','audit','commit']) {
  const f=fixture(),order=await f.app.createPendingOrder('A',request());f.controls.fail=fail;
  await assert.rejects(f.app.confirmFinalQuote('ADMIN',quote(order)),code('UNAVAILABLE'));
  assert.equal(f.state().events.length,1);assert.equal(f.state().orders.get(order.id).quoteStatus,'awaiting_delivery_quote');assert.equal(f.state().orders.get(order.id).revision,1);
 }
});
test('quote and payment races cannot apply stale totals, and paid orders cannot be repriced',async()=>{
 const f=fixture(),order=await f.app.createPendingOrder('A',request());
 const final=await f.app.confirmFinalQuote('ADMIN',quote(order));
 const results=await Promise.allSettled([
  f.app.confirmFinalQuote('ADMIN',quote(order,{expectedRevision:2,idempotencyKey:crypto.randomUUID(),deliveryMinor:20000})),
  f.app.verifyManualPayment('ADMIN',verification({...order,totalMinor:final.totalMinor,quoteRevision:final.quoteRevision},{expectedRevision:2})),
 ]);
 assert.equal(results[0].status,'fulfilled');assert.equal(results[1].status,'rejected');
 const current=f.state().orders.get(order.id);await f.app.verifyManualPayment('ADMIN',verification(current,{expectedRevision:3}));
 await assert.rejects(f.app.confirmFinalQuote('ADMIN',quote(order,{expectedRevision:4,idempotencyKey:crypto.randomUUID()})),code('INVALID_TRANSITION'));
});

function apiFixture() {
 const f=fixture();const calls=[];
 // Test-only dependencies delegate to the same synthetic application transaction fixture.
 const options={enabled:true,environment,allowedOrigins:['https://staging.example.invalid'],dependencies:f.dependencies,
  consumeLimit:async(key,bucket)=>{calls.push({key,bucket});return true;}};
 return {...f,options,calls,api:createOrderApi(options)};
}
const context={ingressKey:'synthetic-trusted-ingress'};
function req(path='/api/orders',body=request(),token='A',headers={}) {
 return new Request('https://api.example.invalid'+path,{method:'POST',headers:{origin:'https://staging.example.invalid','content-type':'application/json',authorization:`Bearer ${token}`,...headers},body:JSON.stringify(body)});
}
test('API stays unavailable without composition and rejects unsafe environment even when enabled',async()=>{
 assert.equal((await createOrderApi()(req(),context)).status,503);
 const f=apiFixture();
 for(const changes of [{enabled:false},{environment:{...environment,APP_ENV:'production'}},{consumeLimit:undefined},{allowedOrigins:['*']}]) {
  assert.equal((await createOrderApi({...f.options,...changes})(req(),context)).status,503);
 }
 assert.equal(f.state().orders.size,0);
});
test('API enforces origin, bearer authentication, method, limits and safe noncacheable errors',async()=>{
 const f=apiFixture();
 assert.equal((await f.api(req('/api/orders',request(),'A',{origin:'https://evil.invalid'}),context)).status,403);
 assert.equal((await f.api(req('/api/orders',request(),'expired'),context)).status,401);
 assert.equal((await f.api(req(),{ingressKey:''})).status,503);
 f.options.consumeLimit=async()=>false;const limited=await f.api(req(),context);assert.equal(limited.status,429);assert.equal(limited.headers.get('Retry-After'),'60');
 f.options.consumeLimit=async()=>{throw new Error('private credential')};const failed=await f.api(req(),context);assert.equal(failed.status,503);assert.ok(!(await failed.text()).includes('private'));assert.equal(failed.headers.get('Cache-Control'),'no-store');
 assert.equal(f.state().orders.size,0);
});
test('API bounds streaming bytes, malformed JSON, unsupported content and preflight permissions',async()=>{
 const f=apiFixture();
 assert.equal((await f.api(req('/api/orders',request(),'A',{'content-type':'text/plain'}),context)).status,415);
 assert.equal((await f.api(req('/api/orders',{padding:'x'.repeat(65536)}),context)).status,413);
 const malformed=new Request('https://api.example.invalid/api/orders',{method:'POST',headers:{origin:f.options.allowedOrigins[0],authorization:'Bearer A','content-type':'application/json'},body:'{'});
 assert.equal((await f.api(malformed,context)).status,400);
 const preflight=new Request('https://api.example.invalid/api/orders',{method:'OPTIONS',headers:{origin:f.options.allowedOrigins[0],'access-control-request-method':'POST','access-control-request-headers':'authorization, content-type'}});
 const response=await f.api(preflight,context);assert.equal(response.status,204);assert.equal(response.headers.get('Access-Control-Allow-Credentials'),null);
 assert.equal(f.state().orders.size,0);
});
test('API preserves owner boundary and runs full synthetic quote/payment lifecycle with trusted admin checks',async()=>{
 const f=apiFixture();const created=await f.api(req(),context);assert.equal(created.status,200);const order=await created.json();
 const read=token=>new Request('https://api.example.invalid/api/orders/'+order.id,{headers:{origin:f.options.allowedOrigins[0],authorization:`Bearer ${token}`}});
 assert.equal((await f.api(read('B'),context)).status,404);assert.equal((await f.api(read('A'),context)).status,200);
 assert.equal((await f.api(req('/api/orders/quote',quote(order),'A'),context)).status,403);
 const final=await (await f.api(req('/api/orders/quote',quote(order),'ADMIN'),context)).json();
 const input=verification({...order,totalMinor:final.totalMinor,quoteRevision:final.quoteRevision},{expectedRevision:2});
 assert.equal((await f.api(req('/api/orders/verify-payment',input,'A'),context)).status,403);
 assert.equal((await f.api(req('/api/orders/verify-payment',input,'ADMIN'),context)).status,200);
 f.controls.adminAllowed=false;assert.equal((await f.api(req('/api/orders/verify-payment',input,'ADMIN'),context)).status,403);
 assert.equal(f.state().events.length,3);assert.ok(f.calls.some(c=>c.bucket==='account'&&c.key===ownerA));
});

test('manual-delivery creation leaves fee and final total unset and cannot accept client pricing',async()=>{
 const f=fixture(),order=await f.app.createPendingOrder('A',request());
 assert.equal(order.quoteStatus,'awaiting_delivery_quote');assert.equal(order.quoteRevision,0);
 assert.equal(order.deliveryMinor,null);assert.equal(order.totalMinor,null);assert.equal(order.subtotalMinor,250100);
 assert.equal('taxMinor' in order,false);assert.equal('discountMinor' in order,false);
 for(const extra of [{deliveryMinor:0},{quoteStatus:'confirmed'},{taxMinor:0},{discountMinor:0}]) await assert.rejects(f.app.createPendingOrder('A',{...request(),...extra}),code('INVALID_REQUEST'));
 await assert.rejects(f.app.verifyManualPayment('ADMIN',verification(order)),code('INVALID_TRANSITION'));
 const draft=savedOrderDraft(order);assert.ok(draft.message.includes('Delivery fee to be confirmed by the seller.'));
 assert.ok(draft.message.includes('Product subtotal: ₦2,501.00'));assert.ok(draft.message.includes('not the final payment amount'));
 assert.ok(!draft.message.includes('Final payable amount:'));assert.ok(!draft.message.includes('Tax:'));
});
test('explicit zero and positive delivery agreements calculate subtotal plus delivery only',async()=>{
 for(const fee of [0,125050,250000]) {
  const f=fixture(),order=await f.app.createPendingOrder('A',request());
  const final=await f.app.confirmFinalQuote('ADMIN',quote(order,{deliveryMinor:fee}));
  assert.equal(final.totalMinor,order.subtotalMinor+fee);assert.equal(final.deliveryMinor,fee);assert.equal(final.quoteRevision,1);
  assert.equal(final.quotedBy,admin);assert.ok(final.quotedAt);assert.equal(f.state().events.at(-1).customerInformed,true);
  const receipt=await f.app.readPendingOrder('A',order.id),draft=savedOrderDraft(receipt);
  assert.ok(draft.message.includes('Final payable amount:'));assert.ok(draft.message.includes('Quote revision: 1'));
  await f.app.verifyManualPayment('ADMIN',verification(receipt));
  assert.equal(f.state().events.at(-1).bankCreditConfirmed,true);assert.equal(f.state().events.at(-1).quoteRevision,1);
 }
});
test('customer notification attestation and exact quote revision are mandatory even with current order revision',async()=>{
 const f=fixture(),order=await f.app.createPendingOrder('A',request());
 for(const customerInformed of [false,undefined,'true']) await assert.rejects(f.app.confirmFinalQuote('ADMIN',quote(order,{customerInformed})),code('INVALID_REQUEST'));
 await f.app.confirmFinalQuote('ADMIN',quote(order));
 await f.app.confirmFinalQuote('ADMIN',quote(order,{expectedRevision:2,idempotencyKey:crypto.randomUUID(),deliveryMinor:0}));
 const current=await f.app.readPendingOrder('A',order.id);
 assert.equal(current.quoteRevision,2);assert.equal(current.totalMinor,current.subtotalMinor);
 await assert.rejects(f.app.verifyManualPayment('ADMIN',verification(current,{expectedQuoteRevision:1})),code('CONFLICT'));
 await assert.rejects(f.app.verifyManualPayment('ADMIN',verification(current,{amountMinor:current.totalMinor+1})),code('AMOUNT_MISMATCH'));
 await f.app.verifyManualPayment('ADMIN',verification(current));
 assert.equal(f.state().events.filter(e=>e.action==='quote.confirmed').length,2);
});
test('admin order retrieval and customer lifecycle reads enforce current authority and ownership',async()=>{
 const f=fixture(),order=await f.app.createPendingOrder('A',request());
 for(const token of ['A','B']) await assert.rejects(f.app.readOrderForQuote(token,order.id),code('FORBIDDEN'));
 assert.equal((await f.app.readOrderForQuote('ADMIN',order.id)).subtotalMinor,250100);
 f.controls.adminAllowed=false;await assert.rejects(f.app.readOrderForQuote('ADMIN',order.id),code('FORBIDDEN'));f.controls.adminAllowed=true;
 await assert.rejects(f.app.readOrderStatus('B',order.id),code('NOT_FOUND'));
 assert.equal((await f.app.readOrderStatus('A',order.id)).quoteStatus,'awaiting_delivery_quote');
 await f.app.confirmFinalQuote('ADMIN',quote(order));const ready=await f.app.readPendingOrder('A',order.id);
 await f.app.verifyManualPayment('ADMIN',verification(ready));
 const status=await f.app.readOrderStatus('A',order.id);assert.equal(status.paymentStatus,'paid');assert.equal('customer' in status,false);assert.equal('verifiedBy' in status,false);
});
test('separate quote payment fulfillment fields project honest stages and reject impossible states',()=>{
 const initial={quoteStatus:'awaiting_delivery_quote',paymentStatus:'pending',fulfillmentStatus:'pending'};
 const current=s=>orderStages(s).find(x=>x.state==='current').label;
 assert.equal(orderStages(initial).length,8);assert.equal(current(initial),'Awaiting delivery quote');
 const confirmed={...initial,quoteStatus:'confirmed'};assert.equal(current(confirmed),'Awaiting payment verification');
 assert.equal(orderStages(confirmed).find(x=>x.label==='Final amount confirmed').state,'complete');
 const paid={...confirmed,paymentStatus:'paid'};assert.equal(current(paid),'Payment confirmed');
 for(const [fulfillmentStatus,label] of [['processing','Processing'],['shipped','Shipped'],['delivered','Delivered'],['cancelled','Order cancelled']]) assert.equal(current({...paid,fulfillmentStatus}),label);
 assert.throws(()=>orderStages({...initial,paymentStatus:'paid'}));assert.throws(()=>orderStages({...confirmed,fulfillmentStatus:'shipped'}));
});
