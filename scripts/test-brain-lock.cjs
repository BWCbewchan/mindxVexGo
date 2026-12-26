const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
const p=await b.newPage();
await p.addInitScript(()=>Object.defineProperty(navigator,'bluetooth',{value:{requestDevice:async ({id})=>({id,gatt:{connected:false}})}}));
await p.goto('http://localhost:3100/brain-hub/index.html');
await p.click('#add');await p.waitForFunction(()=>[...document.querySelectorAll('iframe')].every(f=>f.contentWindow.brainBay));
const results=await p.evaluate(async()=>{
 const [a,b]=[...document.querySelectorAll('iframe')].map(f=>f.contentWindow.navigator.bluetooth);
 const use=(x,id)=>x.requestDevice({id}).then(d=>d.id,()=>false);
 return [await use(a,'A'),await use(b,'A'),await use(b,'B'),await use(a,'B'),await use(a,'A')];
});
assert.deepEqual(results,['A',false,'B',false,'A']);console.log('PASS simulated device exclusivity and reconnect');
const statuses=await p.evaluate(async()=>{
 const post=async d=>fetch('/studio/relay',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)});
 const {key,admin}=await (await post({action:'create'})).json();
 const client='a'.repeat(48),id='b'.repeat(48);
 const data={key,client,id,action:'submit',content:JSON.stringify({platform:'GO',workspace:'<xml/>'})};
 const list=[];
 for(const d of [{key,client,action:'pair'},{key,client:id,action:'pair'},data,data,{...data,id:client},{action:'close',key,admin},data]){
  const r=await post(d);list.push((await r.json()).duplicate?'duplicate':r.status)
 }
 return list;
});
assert.deepEqual(statuses,[200,403,200,'duplicate',409,200,410]);console.log('PASS pairing, replay, queue, revoke');
const guards=await p.evaluate(async()=>{
 const post=async d=>{
  const r=await fetch('/studio/relay',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)});
  return {...await r.json(),http:r.status};
 };
 const {key,admin}=await post({action:'create'}),client='c'.repeat(48);
 const student=(action,fields={})=>post({action,client,key,...fields});
 const teacher=(action,fields={})=>post({action,admin,key,...fields});
 await student('pair');
 await student('live',{revision:0,draft:JSON.stringify({platform:'GO',mode:'Blocks',rconfig:[],workspace:'<xml ></xml>'})});
 const a=await student('start');
 const {grant}=await teacher('grant');
 const {nonce}=await student('access');
 const stale=await student('start',{revision:0,nonce});
 const ok=await student('start',{revision:1,nonce});
 const {command}=await teacher('poll',{grant,phase:'ready'});
 const first=await teacher('claim',{grant,id:command.id});
 const replay=await teacher('claim',{grant,id:command.id});
 await teacher('poll',{grant,phase:'ready'});
 const duplicate=await student('start',{revision:1,nonce});
 await teacher('revoke',{grant});
 const after=await student('start',{revision:1,nonce:ok.nonce});
 await teacher('close');
 return [a.allowed,stale.http,ok.allowed,first.allowed,replay.allowed,duplicate.http,after.allowed];
});
assert.deepEqual(guards,[false,412,true,true,false,412,false]);
console.log('PASS no permission, stale revision, single claim, replay, revoked');
}finally{await b.close()}})()
