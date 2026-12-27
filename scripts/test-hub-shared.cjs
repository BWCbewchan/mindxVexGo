const fs=require('node:fs'),ts=require('typescript'),assert=require('node:assert/strict');
process.env.BRAIN_HUB_RELAY_TOKEN='test-only';
process.env.NEXT_PUBLIC_ROBOTICS_SUPABASE_URL='https://db.invalid';
const rows=new Map();
let conflicts=0;
global.fetch=async(url,opt)=>{
 const q=new URL(url).searchParams,id=q.get('id')?.slice(3);
 await new Promise(r=>setTimeout(r,8));
 const row=rows.get(id);
 if(!opt.body)return Response.json(row&&q.get('version')!=='neq.'+row.version?[row]:[]);
 const next=JSON.parse(opt.body);
 if(id&&q.get('version')!=='eq.'+row.version){conflicts++;return Response.json([])}
 rows.set(next.id,next);
 return Response.json([{version:next.version}]);
};
function load(name){
 const src=fs.readFileSync('app/studio/relay/'+name+'.ts','utf8');
 const out=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 const m={};new Function('exports','require',out)(m,p=>p==='./shared'?load('shared'):require(p));return m;
}
const server=()=>{
 const {POST}=load('route');
 return async data=>{const r=await POST(new Request('https://hub.invalid/studio/relay',{method:'POST',headers:{host:'hub.invalid',origin:'https://hub.invalid','content-type':'application/json'},body:JSON.stringify(data)}));return {status:r.status,...await r.json()}};
};
(async()=>{
 const a=server(),b=server(),draft=JSON.stringify({platform:'GO',mode:'Blocks',workspace:'<xml></xml>',rconfig:[]});
 const {key,admin}=await a({action:'create',draft});assert(key&&admin);
 const client='f'.repeat(48);
 assert((await b({action:'pair',client,key})).paired);
 assert((await a({action:'read',key,admin})).paired);
 const edits=await Promise.all([a({key,admin,action:'edit',revision:1,draft:draft+' '}),b({key,client,action:'live',revision:1,draft:draft+'  '})]);
 assert.equal(edits.filter(e=>!!e.draft).length,1);assert(conflicts>0);
 const c=server();
 assert.equal((await c({action:'read',key,admin})).revision,2);
 assert.equal((await c({action:'read',key,admin:'wrong'})).status,403);
 const issued=await a({action:'grant',admin,key});assert(issued.grant);
 const access=await b({action:'access',client,key});assert(access.allowed);
 assert.equal((await b({action:'run_lock',client,key,locked:true})).status,400);
 assert((await c({action:'run_lock',admin,key,locked:true})).runLocked);
 assert.equal((await b({action:'start',key,client,nonce:access.nonce,revision:2})).allowed,false);
 assert.equal((await a({action:'grant',key,admin})).status,409);
 assert((await server()({action:'read',key,admin})).runLocked);
 assert.equal((await c({action:'run_lock',admin,key,locked:false})).runLocked,false);
 assert.equal((await a({action:'poll',key,admin,grant:issued.grant})).allowed,false);
 console.log('PASS server run lock, stale commands blocked');
 assert((await a({action:'close',key,admin})).closed);
 assert((await b({action:'read',key,admin})).closed);
 assert.equal((await c({action:'rehydrate',key,admin})).status,410);
 console.log('PASS 3 relay instances, concurrent edit conflict, reload, auth, close');
})()
