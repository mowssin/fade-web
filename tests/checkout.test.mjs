import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
import {hmacHex} from '../server/payments/util.mjs';
import stripeAdapter,{verifySignature as stripeVerify} from '../server/payments/stripe.mjs';
import {verifySignature as mpVerify} from '../server/payments/mercadopago.mjs';

const catalog=JSON.parse(readFileSync(fileURLToPath(new URL('../catalog.config.json',import.meta.url)),'utf8'));
const brandConfig=JSON.parse(readFileSync(fileURLToPath(new URL('../brand.config.json',import.meta.url)),'utf8'));
const priceOf=id=>catalog.products.find(p=>p.id===id).priceCents;

const cleanPayments={
 MERCADOPAGO_ACCESS_TOKEN:'',MERCADOPAGO_WEBHOOK_SECRET:'',MERCADOPAGO_METHOD:'checkout',MERCADOPAGO_SANDBOX:'0',
 EFI_CLIENT_ID:'',EFI_CLIENT_SECRET:'',EFI_PIX_KEY:'',EFI_CERT_PATH:'',EFI_KEY_PATH:'',EFI_SANDBOX:'0',
 PAYPAL_CLIENT_ID:'',PAYPAL_CLIENT_SECRET:'',PAYPAL_WEBHOOK_ID:'',PAYPAL_SANDBOX:'0',
 STRIPE_SECRET_KEY:'',STRIPE_WEBHOOK_SECRET:'',
 ASAAS_API_KEY:'',ASAAS_WEBHOOK_TOKEN:'',ASAAS_SANDBOX:'0',
 MANUAL_PAYMENT_ENABLED:'0',MANUAL_PAYMENT_PIX_KEY:'',MANUAL_PAYMENT_HOLDER:'',MANUAL_PAYMENT_INSTRUCTIONS:'',
 PAYMENT_PROVIDERS:'',PAYMENT_CURRENCY:'BRL',FADE_PUBLIC_URL:'',PAYMENT_WEBHOOK_URL:'',PAYMENT_TIMEOUT_MS:'12000',
};

async function start(extra={}){
 const dir=mkdtempSync(join(tmpdir(),'fade-checkout-'));
 const dbPath=join(dir,'test.sqlite');
 const env={...process.env,...cleanPayments,DB_PROVIDER:'sqlite',SQLITE_PATH:dbPath,FADE_PORT:'0',FADE_HOST:'127.0.0.1',FADE_API_ONLY:'1',FADE_SECURE_COOKIE:'0',FADE_ORIGIN:'',SMTP_HOST:'',SMTP_FROM:'',...extra};
 const child=spawn(process.execPath,['server/index.mjs'],{env,stdio:['ignore','pipe','pipe']});
 let stderr='';child.stderr.on('data',x=>stderr+=x);
 const stop=async()=>{if(child.exitCode===null){child.kill();await once(child,'exit');}rmSync(dir,{recursive:true,force:true});};
 try{
  const base=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Timeout: '+stderr)),10000);child.stdout.on('data',x=>{const m=String(x).match(/porta (\d+)/);if(m){clearTimeout(timer);resolve('http://127.0.0.1:'+m[1]);}});child.once('exit',()=>{clearTimeout(timer);reject(Error('Servidor encerrou: '+stderr));});});
  const request=async(path,{method='GET',body,rawBody,headers={},cookie}={})=>{
   const r=await fetch(base+path,{method,headers:{...(body!==undefined?{'Content-Type':'application/json'}:{}),...(cookie?{cookie}:{}),...headers},body:rawBody!==undefined?rawBody:body!==undefined?JSON.stringify(body):undefined});
   let data=null;try{data=await r.json();}catch{}
   return {status:r.status,body:data,cookie:r.headers.get('set-cookie')?.split(';')[0]};
  };
  const api=(path,options={})=>request('/api'+path,options);
  return {env,dir,dbPath,base,request,api,stop};
 }catch(error){if(child.exitCode===null)child.kill();rmSync(dir,{recursive:true,force:true});throw error;}
}

test('Checkout: configuração, preço do servidor, PIX manual, admin, auditoria e marca',async()=>{
 const srv=await start({MANUAL_PAYMENT_ENABLED:'1',MANUAL_PAYMENT_PIX_KEY:'pix@example.com',MANUAL_PAYMENT_HOLDER:'Equipe',MANUAL_PAYMENT_INSTRUCTIONS:'Envie o comprovante com o código do pedido.'});
 try{
  const reg=async nickname=>{const r=await srv.api('/auth/register',{method:'POST',body:{nickname,email:nickname+'@example.com',password:'password-123',confirmPassword:'password-123'}});assert.equal(r.status,201);return r.cookie;};
  const member=await reg('BuyerNick');
  const admin=await reg('AdminNick');
  execFileSync(process.execPath,['scripts/role.mjs','admin','AdminNick'],{env:srv.env});

  const config=await srv.api('/checkout/config');
  assert.equal(config.status,200);
  assert.deepEqual(config.body,{enabled:true,currency:'BRL',providers:[{id:'manual',label:'PIX manual (comprovante)',method:'instructions'}]});

  const valid={provider:'manual',items:['rank-vip','tag-ruby'],nickname:'BuyerNick',email:'Buyer@Example.com'};
  const created=await srv.api('/checkout/order',{method:'POST',body:valid});
  assert.equal(created.status,201);
  const order=created.body;
  assert.match(order.id,/^[a-f0-9-]{36}$/);
  assert.equal(order.status,'pending');
  assert.equal(order.provider,'manual');
  assert.equal(order.currency,'BRL');
  assert.equal(order.amountCents,priceOf('rank-vip')+priceOf('tag-ruby'));
  assert.deepEqual(order.items,[{name:catalog.products.find(p=>p.id==='rank-vip').name,priceCents:priceOf('rank-vip')},{name:catalog.products.find(p=>p.id==='tag-ruby').name,priceCents:priceOf('tag-ruby')}]);
  assert.equal(order.nickname,'BuyerNick');
  assert.equal(order.payment.type,'instructions');
  assert.equal(order.payment.pixKey,'pix@example.com');
  assert.equal(order.payment.holder,'Equipe');
  assert.equal(order.payment.reference,order.id);
  assert.equal(order.payment.instructions,'Envie o comprovante com o código do pedido.');
  assert.equal(order.customer,undefined);
  assert.equal(order.providerRef,undefined);
  assert.equal(JSON.stringify(order).includes('buyer@example.com'),false);
  assert.equal(JSON.stringify(order).includes('Buyer@Example.com'),false);

  for(const [body,label] of [
   [{...valid,items:['rank-vip','rank-vip']},'itens duplicados'],
   [{...valid,items:[]},'carrinho vazio'],
   [{...valid,items:['produto-inexistente']},'produto inválido'],
   [{...valid,items:Array.from({length:41},(_,i)=>'item-'+i)},'mais de 40 itens'],
   [{...valid,items:'rank-vip'},'itens não-array'],
   [{...valid,nickname:'ab'},'nickname curto'],
   [{...valid,nickname:'nome inválido'},'nickname com espaço'],
   [{...valid,email:'sem-arroba'},'e-mail inválido'],
   [{...valid,provider:'inexistente'},'provedor desconhecido'],
   [{...valid,provider:'stripe'},'provedor não configurado'],
  ]){
   const r=await srv.api('/checkout/order',{method:'POST',body});
   assert.equal(r.status,400,label+': '+JSON.stringify(r.body));
  }

  const crossSite=await srv.api('/checkout/order',{method:'POST',body:valid,headers:{'Sec-Fetch-Site':'cross-site'}});
  assert.equal(crossSite.status,403);

  const fetched=await srv.api('/checkout/order/'+order.id);
  assert.equal(fetched.status,200);
  assert.deepEqual(fetched.body,order);
  assert.equal((await srv.api('/checkout/order/00000000-0000-4000-8000-000000000000')).status,404);
  assert.equal((await srv.api('/checkout/order/abc')).status,404);
  const confirm=await srv.api('/checkout/order/'+order.id+'/confirm',{method:'POST',body:{}});
  assert.equal(confirm.status,200);
  assert.equal(confirm.body.status,'pending');
  assert.equal((await srv.api('/checkout/order/'+order.id+'/confirm')).status,405);

  for(const [method,path] of [['GET','/admin/orders'],['GET','/checkout/config']]){if(path==='/admin/orders')assert.equal((await srv.api(path,{cookie:member})).status,403);}
  assert.equal((await srv.api('/admin/orders',{method:'POST',body:{id:order.id,action:'confirm'},cookie:admin})).status,200);
  assert.equal((await srv.api('/admin/orders',{method:'GET',cookie:member})).status,403);
  const list=await srv.api('/admin/orders',{cookie:admin});
  assert.equal(list.status,200);
  const listed=list.body.orders.find(o=>o.id===order.id);
  assert.ok(listed);
  assert.equal(listed.customer.email,'buyer@example.com');
  assert.equal(listed.amountCents,order.amountCents);
  assert.equal(listed.items.length,2);

  const second=await srv.api('/checkout/order',{method:'POST',body:{...valid,items:['tag-emerald'],nickname:'OtherNick',email:'other@example.com'}});
  assert.equal(second.status,201);
  assert.equal(second.body.amountCents,priceOf('tag-emerald'));
  assert.deepEqual((await srv.api('/admin/orders',{method:'POST',body:{id:second.body.id,action:'cancel'},cookie:admin})).body,{ok:true,status:'cancelled'});
  assert.equal((await srv.api('/admin/orders',{method:'POST',body:{id:second.body.id,action:'confirm'},cookie:admin})).status,409);
  assert.equal((await srv.api('/checkout/order/'+second.body.id)).body.status,'cancelled');
  assert.deepEqual((await srv.api('/admin/orders',{method:'POST',body:{id:second.body.id,action:'cancel'},cookie:admin})).body,{ok:true,status:'cancelled'});

  const third=await srv.api('/checkout/order',{method:'POST',body:valid});
  assert.equal(third.status,201);
  assert.deepEqual((await srv.api('/admin/orders',{method:'POST',body:{id:third.body.id,action:'confirm'},cookie:admin})).body,{ok:true,status:'paid'});
  const paid=await srv.api('/checkout/order/'+third.body.id);
  assert.equal(paid.body.status,'paid');
  assert.ok(paid.body.paidAt);
  assert.equal((await srv.api('/admin/orders',{method:'POST',body:{id:third.body.id,action:'cancel'},cookie:admin})).status,409);
  assert.equal((await srv.api('/admin/orders',{method:'POST',body:{id:'00000000-0000-4000-8000-000000000000',action:'confirm'},cookie:admin})).status,404);
  assert.equal((await srv.api('/admin/orders',{method:'POST',body:{id:third.body.id,action:'outra'},cookie:admin})).status,400);
  assert.equal((await srv.api('/admin/orders',{method:'POST',body:{id:'invalido',action:'confirm'},cookie:admin})).status,400);

  const logs=(await srv.api('/mod/log',{cookie:admin})).body.logs;
  assert.ok(logs.some(l=>l.action==='Confirmar pedido'&&l.target===third.body.id&&l.actor==='AdminNick'));
  assert.ok(logs.some(l=>l.action==='Cancelar pedido'&&l.target===second.body.id));
  assert.ok(Array.isArray(logs));

  const settings=(await srv.api('/site/settings')).body;
  assert.equal(settings.brandName,brandConfig.name);
  assert.equal((await srv.api('/admin/settings',{method:'POST',body:{...settings,brandName:'Meu\nSite'},cookie:admin})).status,400);
  assert.equal((await srv.api('/admin/settings',{method:'POST',body:{...settings,brandName:'<script>'},cookie:admin})).status,400);
  const renamed=await srv.api('/admin/settings',{method:'POST',body:{...settings,brandName:'Meu Servidor X'},cookie:admin});
  assert.equal(renamed.status,200);
  assert.equal((await srv.api('/site/settings')).body.brandName,'Meu Servidor X');
  const after=await srv.api('/checkout/order',{method:'POST',body:valid});
  assert.equal(after.status,201);
  assert.equal(after.body.nickname,'BuyerNick');

  assert.equal((await srv.api('/payments/webhook/manual',{method:'POST',body:{}})).status,404);
  assert.equal((await srv.api('/payments/webhook/desconhecido',{method:'POST',body:{}})).status,404);
  assert.equal((await srv.api('/payments/webhook/manual')).status,405);
 }finally{await srv.stop();}
});

test('Checkout: applyPaymentEvent valida provedor, valor, falha tardia e deduplicação',async()=>{
 const srv=await start({MANUAL_PAYMENT_ENABLED:'1',MANUAL_PAYMENT_PIX_KEY:'pix@example.com'});
 try{
  const makeOrder=async items=>{const r=await srv.api('/checkout/order',{method:'POST',body:{provider:'manual',items,nickname:'EventNick',email:'event@example.com'}});assert.equal(r.status,201);return r.body;};
  const one=await makeOrder(['rank-blade']);
  const two=await makeOrder(['chaos-1']);
  Object.assign(process.env,{DB_PROVIDER:'sqlite',SQLITE_PATH:srv.dbPath,MANUAL_PAYMENT_ENABLED:'1',MANUAL_PAYMENT_PIX_KEY:'pix@example.com',FADE_ORIGIN:''});
  const {openDatabase}=await import('../server/db.mjs');
  const {applyPaymentEvent}=await import('../server/checkout.mjs');
  const db=await openDatabase();
  try{
   assert.equal(await applyPaymentEvent(db,'manual',null),0);
   assert.equal(await applyPaymentEvent(db,'manual',{orderId:'invalido',status:'paid',eventId:'evt-bad'}),0);
   assert.equal(await applyPaymentEvent(db,'manual',{orderId:'00000000-0000-4000-8000-000000000000',status:'paid',eventId:'evt-missing'}),0);
   assert.equal(await applyPaymentEvent(db,'stripe',{orderId:one.id,status:'paid',amountCents:one.amountCents,eventId:'evt-provider'}),0);
   assert.equal(await applyPaymentEvent(db,'manual',{orderId:one.id,status:'paid',amountCents:one.amountCents-1,eventId:'evt-amount'}),0);
   assert.equal(await applyPaymentEvent(db,'manual',{orderId:one.id,status:'paid',amountCents:one.amountCents,eventId:'evt-amount'}),0);
   assert.equal((await srv.api('/checkout/order/'+one.id)).body.status,'pending');

   assert.equal(await applyPaymentEvent(db,'manual',{orderId:one.id,status:'paid',amountCents:one.amountCents,eventId:'evt-paid',providerPaymentId:'pix-123'}),1);
   assert.equal(await applyPaymentEvent(db,'manual',{orderId:one.id,status:'paid',amountCents:one.amountCents,eventId:'evt-paid'}),0);
   assert.equal(await applyPaymentEvent(db,'manual',{orderId:one.id,status:'failed',eventId:'evt-fail-after-paid'}),0);
   const oneAfter=await srv.api('/checkout/order/'+one.id);
   assert.equal(oneAfter.body.status,'paid');
   assert.ok(oneAfter.body.paidAt);
   assert.equal(JSON.stringify(oneAfter.body).includes('pix-123'),false);

   assert.equal(await applyPaymentEvent(db,'manual',{orderId:two.id,status:'failed',eventId:'evt-fail'}),0);
   assert.equal((await srv.api('/checkout/order/'+two.id)).body.status,'failed');
   assert.equal(await applyPaymentEvent(db,'manual',{orderId:two.id,status:'failed',eventId:'evt-fail-2'}),0);
   assert.equal(await applyPaymentEvent(db,'manual',{orderId:two.id,status:'paid',amountCents:two.amountCents,eventId:'evt-late'}),1);
   assert.equal((await srv.api('/checkout/order/'+two.id)).body.status,'paid');
  }finally{await db.close();}
 }finally{await srv.stop();}
});

test('Checkout: assinaturas de webhook (Stripe e Mercado Pago) e rota de webhook',async()=>{
 const secret='whsec_test_secret';
 const sign=(rawBody,ts=Math.floor(Date.now()/1000))=>`t=${ts},v1=${hmacHex(secret,`${ts}.${rawBody}`)}`;
 const paidBody=JSON.stringify({id:'evt_paid',type:'checkout.session.completed',data:{object:{id:'cs_1',client_reference_id:'00000000-0000-4000-8000-000000000001',amount_total:3998,payment_status:'paid',payment_intent:'pi_1'}}});
 const stripeCfg={secretKey:'',webhookSecret:secret};

 assert.equal(stripeVerify({header:sign('{}'),rawBody:'{}',secret}),true);
 assert.equal(stripeVerify({header:sign('{}'),rawBody:'{"x":1}',secret}),false);
 assert.equal(stripeVerify({header:sign('{}',Math.floor(Date.now()/1000)-1000),rawBody:'{}',secret}),false);
 assert.equal(stripeVerify({header:'t=1,v1=invalido',rawBody:'{}',secret}),false);
 assert.equal(stripeVerify({header:'',rawBody:'{}',secret}),false);

 await assert.rejects(()=>stripeAdapter.webhook({headers:{},rawBody:'{}',cfg:{webhookSecret:''}}),e=>e.status===503);
 await assert.rejects(()=>stripeAdapter.webhook({headers:{'stripe-signature':sign(paidBody)},rawBody:'{}',cfg:stripeCfg}),e=>e.status===401);
 assert.deepEqual(await stripeAdapter.webhook({headers:{'stripe-signature':sign('{}')},rawBody:'{}',cfg:stripeCfg}),[]);
 const directIgnored=JSON.stringify({id:'evt_ignored',type:'payment_intent.created',data:{object:{}}});
 assert.deepEqual(await stripeAdapter.webhook({headers:{'stripe-signature':sign(directIgnored)},rawBody:directIgnored,cfg:stripeCfg}),[]);

 const paid=await stripeAdapter.webhook({headers:{'stripe-signature':sign(paidBody)},rawBody:paidBody,cfg:stripeCfg});
 assert.equal(paid.length,1);
 assert.deepEqual(paid[0],{eventId:'stripe-evt_paid',orderId:'00000000-0000-4000-8000-000000000001',amountCents:3998,status:'paid',providerPaymentId:'pi_1'});
 const unpaidBody=JSON.stringify({id:'evt_unpaid',type:'checkout.session.completed',data:{object:{id:'cs_2',client_reference_id:'00000000-0000-4000-8000-000000000001',amount_total:3998,payment_status:'unpaid'}}});
 assert.deepEqual(await stripeAdapter.webhook({headers:{'stripe-signature':sign(unpaidBody)},rawBody:unpaidBody,cfg:stripeCfg}),[]);
 const expiredBody=JSON.stringify({id:'evt_expired',type:'checkout.session.expired',data:{object:{id:'cs_3',client_reference_id:'00000000-0000-4000-8000-000000000002',amount_total:1999}}});
 const expired=await stripeAdapter.webhook({headers:{'stripe-signature':sign(expiredBody)},rawBody:expiredBody,cfg:stripeCfg});
 assert.equal(expired.length,1);
 assert.equal(expired[0].status,'failed');
 assert.equal(expired[0].eventId,'stripe-evt_expired');

 const mpTs='1700000000';
 const mpHeader='ts='+mpTs+',v1='+hmacHex('mp-secret',`id:42;request-id:req-1;ts:${mpTs};`);
 assert.equal(mpVerify({xSignature:mpHeader,xRequestId:'req-1',dataId:'42',secret:'mp-secret'}),true);
 assert.equal(mpVerify({xSignature:mpHeader,xRequestId:'req-1',dataId:'43',secret:'mp-secret'}),false);
 assert.equal(mpVerify({xSignature:mpHeader,xRequestId:'outro',dataId:'42',secret:'mp-secret'}),false);
 assert.equal(mpVerify({xSignature:mpHeader,xRequestId:'req-1',dataId:'42',secret:''}),false);
 assert.equal(mpVerify({xSignature:'formato-invalido',xRequestId:'req-1',dataId:'42',secret:'mp-secret'}),false);

 const srv=await start({STRIPE_SECRET_KEY:'sk_test_fake',STRIPE_WEBHOOK_SECRET:secret});
 try{
  const cfg=await srv.api('/checkout/config');
  assert.deepEqual(cfg.body.providers.map(p=>p.id),['stripe']);
  assert.equal(cfg.body.enabled,true);

  const bad=await srv.request('/api/payments/webhook/stripe',{method:'POST',rawBody:paidBody,headers:{'stripe-signature':'t=1,v1=deadbeef','Content-Type':'application/json'}});
  assert.equal(bad.status,401);
  const unsigned=await srv.request('/api/payments/webhook/stripe',{method:'POST',rawBody:paidBody,headers:{'Content-Type':'application/json'}});
  assert.equal(unsigned.status,401);
  const ignoredBody=JSON.stringify({id:'evt_http_ignored',type:'payment_intent.created',data:{object:{}}});
  const ignored=await srv.request('/api/payments/webhook/stripe',{method:'POST',rawBody:ignoredBody,headers:{'Content-Type':'application/json','stripe-signature':sign(ignoredBody)}});
  assert.equal(ignored.status,200);
  assert.deepEqual(ignored.body,{received:true,processed:0});
  const unknown=await srv.request('/api/payments/webhook/desconhecido',{method:'POST',body:{}});
  assert.equal(unknown.status,404);
  const getWebhook=await srv.request('/api/payments/webhook/stripe');
  assert.equal(getWebhook.status,405);
 }finally{await srv.stop();}
});
