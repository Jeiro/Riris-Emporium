import test from 'node:test';
import assert from 'node:assert/strict';
import { customerWhatsAppNumber, automaticOrderReceipt } from '../src/lib/automaticCheckout.ts';
import { notificationParts, dispatchShopNotifications, sendShopPart } from '../../server/src/shopNotification.ts';
const id='11111111-1111-4111-8111-111111111111';
const order={reference:'RE-'+id,claim:id,part:1,customer:{firstName:'Fixture',lastName:'Buyer',phone:'+2348000000000',
  address:'1 Example Road',city:'Ikeja',state:'Lagos',zipCode:'100001'},items:[{name:'Bag',quantity:2,lineAmountMinor:800000},
  {name:'Scarf',quantity:1,lineAmountMinor:200000}],subtotalMinor:1000000};
const env={VERCEL_ENV:'production',RIRIS_SHOP_NOTIFICATIONS:'true',SUPABASE_URL:'https://zsbsvlizuisbjnbtyezq.supabase.co',
  RIRIS_WORKER_SUPABASE_KEY:'sb_secret_synthetic',WHATSAPP_PHONE_NUMBER_ID:'123',WHATSAPP_ACCESS_TOKEN:'synthetic',
  WHATSAPP_TEMPLATE_NAME:'riris_shop_order',WHATSAPP_TEMPLATE_LANGUAGE:'en',WHATSAPP_GRAPH_VERSION:'v27.0'};
const config={phoneId:'123',token:'fixture',template:'riris_shop_order',language:'en',version:'v27.0'};
test('shop receives the full cart, address and customer chat link using the fixed shop inbox',async()=>{
  const calls=[];
  await dispatchShopNotifications(env,async(url,init)=>{
    const data=JSON.parse(init.body);
    calls.push(new URL(url).pathname);
    if(url.endsWith('claim_shop_notification'))return Response.json(order);
    if(url.endsWith('/messages')){
      assert.equal(data.to,'2348072105878');assert.equal(data.type,'template');
      const [ref,part,details]=data.template.components[0].parameters;
      assert.equal(ref.text,order.reference);assert.equal(part.text,'1/1');
      for(const value of ['Bag × 2','Scarf × 1','₦10,000.00','1 Example Road, Ikeja, Lagos, 100001','https://wa.me/2348000000000','bank account details'])assert.ok(details.text.includes(value));
      return Response.json({messages:[{id:'wamid.fixture'}]});
    }
    assert.deepEqual(data,{ticket:id,outcome:'accepted',message_id:'wamid.fixture'});
    return new Response(null,{status:204});
  });
  assert.equal(calls.length,3);
});
test('all parts retain the reference and every item even for a hundred products',async()=>{
  const large={...order,items:Array.from({length:100},(_,i)=>({name:'Product '+i+' '+('👜'.repeat(80)),quantity:1,lineAmountMinor:123}))};
  const parts=notificationParts(large);assert.ok(parts.length>1);assert.ok(parts.every(p=>p.length<=700));
  for(const item of large.items)assert.ok(parts.some(p=>p.includes(item.name)));
  for(const part of [1,parts.length]){
    const result=await sendShopPart({...large,part},config,async(_url,options)=>{
      const [ref,label,body]=JSON.parse(options.body).template.components[0].parameters;
      assert.equal(ref.text,order.reference);assert.equal(label.text,part+'/'+parts.length);assert.equal(body.text,parts[part-1]);
      return Response.json({messages:[{id:'wamid.fixture'}]});
    });
    assert.equal(result.outcome,part===1?'next':'accepted');
  }
});
test('handles rate limits, uncertain submissions and disabled configuration',async()=>{
  for(const [transport,expected] of [[()=>new Response(null,{status:429}),'retry'],[()=>Response.json({error:{code:131056}},{status:400}),'retry'],
    [()=>{throw new Error('connection lost')},'review'],[()=>Response.json({messages:[]}),'review']]){
    assert.equal((await sendShopPart(order,config,transport)).outcome,expected);
  }
  for(const change of [{VERCEL_ENV:'preview'},{RIRIS_SHOP_NOTIFICATIONS:'false'},{WHATSAPP_ACCESS_TOKEN:''},{SUPABASE_URL:'https://elsewhere.example'}]){
    let calls=0;await assert.rejects(dispatchShopNotifications({...env,...change},async()=>{calls++;}));assert.equal(calls,0);
  }
});
test('checkout accepts Nigerian and international WhatsApp numbers and validates the saved reference',()=>{
  for(const value of ['0807 123 4567','2348071234567','+234 807 123 4567'])assert.equal(customerWhatsAppNumber(value),'+2348071234567');
  assert.equal(customerWhatsAppNumber('+44 7700 900123'),'+447700900123');
  assert.throws(()=>customerWhatsAppNumber('0123'));assert.throws(()=>automaticOrderReceipt({id,reference:'fake'}));
  assert.equal(automaticOrderReceipt({id,reference:order.reference}).id,id);
});
