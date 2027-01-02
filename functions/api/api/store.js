import {validateCart,currency} from '../../assets/store-catalog.js';
const json=(v,status=200)=>Response.json(v,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
const enc=new TextEncoder(),hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const hmac=async(s,v)=>hex(await crypto.subtle.sign('HMAC',await crypto.subtle.importKey('raw',enc.encode(s),{name:'HMAC',hash:'SHA-256'},false,['sign']),typeof v==='string'?enc.encode(v):v));
function equal(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return !d;}
const token=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const configured=e=>e.STORE_TEST_ENABLED==='true'&&/^rzp_test_[A-Za-z0-9]+$/.test(e.RAZORPAY_KEY_ID||'')&&typeof e.RAZORPAY_KEY_SECRET==='string'&&e.RAZORPAY_KEY_SECRET.length>=12&&!!e.STORE_DB&&!!e.STORE_FILES&&typeof e.STORE_WEBHOOK_SECRET==='string'&&e.STORE_WEBHOOK_SECRET.length>=24;
async function ready(e){if(!configured(e))return false;try{await e.STORE_DB.prepare('SELECT id FROM store_orders LIMIT 1').bind().first();await e.STORE_DB.prepare('SELECT event_id FROM store_webhooks LIMIT 1').bind().first();return !!await e.STORE_FILES.head('sandbox/delivery-test.txt');}catch{return false;}}
const idOK=(s,p)=>typeof s==='string'&&new RegExp('^'+p+'_[A-Za-z0-9]+$').test(s);
async function razor(e,path,body){const r=await fetch('https://api.razorpay.com/v1/'+path,{method:body?'POST':'GET',headers:{authorization:'Basic '+btoa(e.RAZORPAY_KEY_ID+':'+e.RAZORPAY_KEY_SECRET),'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});if(!r.ok)throw Error('gateway');return r.json()}
const find=(e,id)=>e.STORE_DB.prepare('SELECT * FROM store_orders WHERE id=?').bind(id).first();
async function own(e,b){if(!idOK(b.orderId,'order')||typeof b.access!=='string'||!/^[a-f0-9]{64}$/.test(b.access))return null;const o=await find(e,b.orderId);return o&&Date.now()-o.created_at<7*24*60*60*1000&&equal(o.access_hash,await hash(b.access))?o:null;}
function publicOrder(o){return {id:o.id,receipt:o.receipt,createdAt:o.created_at,paidAt:o.paid_at,paymentId:o.payment_id,status:o.status,items:JSON.parse(o.items_json),amount:o.amount,currency:o.currency,mode:'test'};}
async function reconcile(e,o,pid){if(!idOK(pid,'pay'))throw Error('payment');const p=await razor(e,'payments/'+pid);if(p.id!==pid||p.order_id!==o.id||p.amount!==o.amount||p.currency!==o.currency)throw Error('mismatch');
 if(p.amount_refunded>0||p.status==='refunded'){await e.STORE_DB.prepare("UPDATE store_orders SET status='revoked',revoked_at=? WHERE id=? AND status!='revoked'").bind(Date.now(),o.id).run();}
 else if(p.status==='captured'){await e.STORE_DB.prepare("UPDATE store_orders SET status='paid',payment_id=?,paid_at=? WHERE id=? AND status='created'").bind(pid,Date.now(),o.id).run();}
 return find(e,o.id);
}
async function webhook(request,e){if(request.method!=='POST')return json({error:'METHOD'},405);
 const sig=request.headers.get('x-razorpay-signature'),eventId=request.headers.get('x-razorpay-event-id');
 const raw=await request.arrayBuffer();if(raw.byteLength>262144||!eventId||eventId.length>200||!equal(await hmac(e.STORE_WEBHOOK_SECRET,raw),sig))return json({error:'SIGNATURE'},403);
 const event=JSON.parse(new TextDecoder().decode(raw));
 if(!['payment.captured','order.paid','refund.processed'].includes(event.event))return json({ok:true});
 const seen=await e.STORE_DB.prepare('SELECT event_id FROM store_webhooks WHERE event_id=?').bind(eventId).first();if(seen)return json({ok:true});
 let pid=event.payload?.payment?.entity?.id||event.payload?.refund?.entity?.payment_id;
 if(!idOK(pid,'pay'))return json({error:'PAYMENT'},400);
 const p=await razor(e,'payments/'+pid);if(!idOK(p.order_id,'order'))return json({error:'ORDER'},400);
 const o=await find(e,p.order_id);
 if(o)await reconcile(e,o,pid);
 await e.STORE_DB.prepare('INSERT OR IGNORE INTO store_webhooks(event_id,received_at,kind) VALUES(?,?,?)').bind(eventId,Date.now(),event.event).run();
 return json({ok:true});
}
export async function onRequest({request,env:e}){
 const u=new URL(request.url);
 try{
 if(u.pathname==='/api/store/webhook'){if(!configured(e))return json({error:'NOT_CONFIGURED'},503);return await webhook(request,e);}
 if(request.method==='GET')return json({configured:await ready(e),mode:'test',database:!!e.STORE_DB,storage:!!e.STORE_FILES,webhook:!!e.STORE_WEBHOOK_SECRET});
 if(request.method!=='POST')return json({error:'METHOD'},405);
 if(!configured(e))return json({error:'TEST_GATEWAY_NOT_CONFIGURED'},503);
 if(request.headers.get('origin')!==u.origin||!(request.headers.get('content-type')||'').startsWith('application/json'))return json({error:'INVALID_REQUEST'},403);
 const raw=await request.text();if(raw.length>12000)return json({error:'INVALID_REQUEST'},400);
 let b;try{b=JSON.parse(raw)}catch{return json({error:'INVALID_REQUEST'},400)}
 if(b?.action==='create'){
 let cart;try{cart=validateCart(b.ids)}catch{return json({error:'INVALID_CART'},400)}
 if(b.accepted!==true)return json({error:'TERMS_REQUIRED'},400);
 // Sandbox requires dummy payload, never a real family. Reject before creating any payment if absent.
 if(!await ready(e))return json({error:'TEST_STORAGE_NOT_READY'},503);
 const items=cart.map(p=>({id:p.id,name:p.en.name,nameDe:p.de.name,amount:p.amount,version:p.version}));
 const amount=items.reduce((s,p)=>s+p.amount,0),receipt='ABT-'+crypto.randomUUID().replaceAll('-','').slice(0,30),access=token();
 const order=await razor(e,'orders',{amount,currency,receipt,notes:{mode:'AniBIM TEST only',familyCount:String(items.length)}});
 if(!idOK(order.id,'order')||order.amount!==amount||order.currency!==currency)throw Error('gateway');
 await e.STORE_DB.prepare("INSERT INTO store_orders(id,receipt,created_at,access_hash,items_json,amount,currency,policy_version,accepted_at,status) VALUES(?,?,?,?,?,?,?,?,?,'created')").bind(order.id,receipt,Date.now(),await hash(access),JSON.stringify(items),amount,currency,'sandbox-v34',Date.now()).run();
 return json({id:order.id,amount,currency,key:e.RAZORPAY_KEY_ID,access});
 }
 const o=await own(e,b||{});if(!o)return json({error:'ORDER_NOT_FOUND'},404);
 if(b.action==='verify'){
 if(!idOK(b.paymentId,'pay')||!equal(await hmac(e.RAZORPAY_KEY_SECRET,o.id+'|'+b.paymentId),b.signature))return json({error:'INVALID_SIGNATURE'},400);
 const updated=await reconcile(e,o,b.paymentId);return json({verified:true,captured:updated.status==='paid',paymentId:updated.payment_id,order:publicOrder(updated)});
 }
 if(b.action==='status'){
 // Webhook reconciles later captures. Recheck recorded payments for refunds.
 const updated=o.status==='paid'&&o.payment_id?await reconcile(e,o,o.payment_id):o;
 return json({order:publicOrder(updated)});
 }
 if(b.action==='download'){
 if(o.status!=='paid'||!o.payment_id||!JSON.parse(o.items_json).some(i=>i.id===b.productId))return json({error:'NOT_ENTITLED'},403);
 // Recheck provider at download time, even if refund webhook has not arrived.
 const updated=await reconcile(e,o,o.payment_id);if(updated.status!=='paid')return json({error:'NOT_ENTITLED'},403);
 const itemId=b.productId;
 const fixture=/^rfa-[0-9a-f]{32}$/.test(itemId)?await e.STORE_FILES.get('sandbox/families/'+itemId+'.rfa'):null;
 const obj=fixture||await e.STORE_FILES.get('sandbox/delivery-test.txt');if(!obj)return json({error:'FILE_MISSING'},404);
 return new Response(obj.body,{headers:{'content-type':'application/octet-stream','content-disposition':fixture?'attachment; filename="AniBIM-SANDBOX-family.rfa"':'attachment; filename="AniBIM-SANDBOX-test.txt"','cache-control':'private, no-store','x-content-type-options':'nosniff'}});
 }
 return json({error:'INVALID_ACTION'},400);
 }catch(err){console.error('AniBIM store request failed',err?.name||'Error');return json({error:'STORE_REQUEST_FAILED'},502);}
}
