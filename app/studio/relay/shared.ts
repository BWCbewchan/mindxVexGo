import {randomUUID} from 'node:crypto';

// A version check avoids downloading unchanged programs on every heartbeat.
// Only the relay server holds the header required by the table's RLS policy.
type Row={version:string,payload:string|null};
const cache=new Map<string,Row>();
function remember(key:string,row:Row){
 if(cache.size>=48)cache.delete(cache.keys().next().value!);
 cache.set(key,row);
 return row;
}
export function sharedRelay(){
 const token=process.env.BRAIN_HUB_RELAY_TOKEN?.trim();
 if(!token)return;
 const url=process.env.NEXT_PUBLIC_ROBOTICS_SUPABASE_URL!;
 const headers={apikey:process.env.NEXT_PUBLIC_ROBOTICS_SUPABASE_PUBLISHABLE_KEY!,'x-brain-relay':token,'content-type':'application/json'};
 async function request(query:string,init:RequestInit={}){
  return fetch(url+'/rest/v1/robotics_hub_sessions?'+query,{...init,headers:{...headers,...init.headers},cache:'no-store',signal:AbortSignal.timeout(7000)});
 }
 return {
  async load(id:string):Promise<Row|undefined>{
   const prev=cache.get(id);
   const r=await request('select=version,payload&id=eq.'+id+(prev?'&version=neq.'+prev.version:''));
   if(!r.ok)throw Error('relay read '+r.status);
   const [row]=await r.json();
   if(!row)return prev;
   return remember(id,{version:row.version,payload:row.payload===null?null:JSON.stringify(row.payload)});
  },
  async commit(id:string,before:Row|undefined,payload:string|null){
   const version=randomUUID();
   const r=await request(before?'id=eq.'+id+'&version=eq.'+before.version+'&select=version':'select=version',{
    method:before?'PATCH':'POST',headers:{Prefer:'return=representation'},
    body:JSON.stringify({id,version,payload:payload===null?null:JSON.parse(payload),updated_at:new Date().toISOString()})
   });
   if(r.status===409||r.ok&&!(await r.json()).length){cache.delete(id);return false}
   if(!r.ok)throw Error('relay write '+r.status);
   remember(id,{version,payload});
   return true;
  }
 };
}
