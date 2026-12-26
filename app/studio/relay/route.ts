import {mkdirSync,readFileSync,renameSync,writeFileSync,existsSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {networkInterfaces} from 'node:os';
import QRCode from 'qrcode';

function lanNetworks(){
 const list=Object.entries(networkInterfaces()).flatMap(([name,addresses])=>
  (addresses||[]).filter(a=>a.family==='IPv4'&&!a.internal&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address))
  .map(a=>({name,address:a.address})));
 return list.filter(n=>!/vEthernet|VirtualBox|VMware|WSL|Docker|Hyper-V|Tailscale|Loopback/i.test(n.name))
  .sort((a,b)=>Number(/wi-?fi|wireless|wlan/i.test(b.name))-Number(/wi-?fi|wireless|wlan/i.test(a.name)));
}
async function groupQr(key:string,address?:string){
 const networks=lanNetworks();
 const network=networks.find(n=>n.address===address)||networks[0];
 if(!network)return {networks,urls:[]};
 const url='http://'+network.address+':3100/brain-hub/student.html#'+key;
 return {networks,urls:[{url,qr:await QRCode.toDataURL(url,{width:220,margin:4})}]};
}
type Control={grant:string,nonce:string,beat:number,student:number,phase:string,
 command?:{id:string,revision:number,until:number},stop:boolean};
type Snapshot={revision:number,at:number,actor:string,content:string};
type Slot={key:string,control?:Control,activeAt?:number,draft?:string,revision?:number,admin:string,client:string,job?:{id:string,content:string},seen:Set<string>};
// Only durable lesson data crosses a restart. Hardware grants and commands stay in memory.
function folder(key:string){
 return join(process.env.BRAIN_HUB_DATA_DIR||join(homedir(),'.mindx-brain-hub'),key);
}
function write(key:string,name:string,value:unknown){
 const dir=folder(key);
 mkdirSync(dir,{recursive:true,mode:0o700});
 const path=join(dir,name);
 writeFileSync(path+'.tmp',JSON.stringify(value),{mode:0o600,flush:true});
 renameSync(path+'.tmp',path);
}
function persist(slot:Slot){
 const {key,admin,client,revision,job,seen}=slot;
 write(key,'session.json',{key,admin,client,revision,job,seen:[...seen]});
 slots.set(key,slot);
}
function snapshot(key:string,n:number):Snapshot{
 return JSON.parse(readFileSync(join(folder(key),n+'.json'),'utf8'));
}
function lookup(key:string){
 if(typeof key!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(key)||key.length!==36)return;
 const path=join(folder(key),'session.json');
 if(!existsSync(path)){slots.delete(key);return}
 const cached=slots.get(key);
 if(cached)return cached;
 const saved=JSON.parse(readFileSync(path,'utf8'));
 const slot:Slot={...saved,key,seen:new Set<string>(saved.seen)};
 if(slot.revision)slot.draft=snapshot(key,slot.revision).content;
 slots.set(key,slot);
 return slot;
}
function validDraft(draft:unknown):draft is string{
 if(typeof draft!=='string'||draft.length>450000)return false;
 try{
  const file=JSON.parse(draft);
  return file.platform==='GO'&&file.mode==='Blocks'&&Array.isArray(file.rconfig)&&
   typeof file.workspace==='string'&&/^<xml[ >]/.test(file.workspace);
 }catch{return false}
}
function exchange(slot:Slot,d:{revision:number,draft?:string},actor='Học viên'){
 const revision=slot.revision||0;
 if(d.revision!==revision)return reply({revision,draft:slot.draft});
 if(d.draft!==undefined&&d.draft!==slot.draft){
  if(typeof d.draft!=='string'||d.draft.length>450000)return reply({},413);
  if(!validDraft(d.draft))return reply({},422);
  const next={...slot,draft:d.draft,revision:revision+1};
  write(slot.key,next.revision+'.json',{revision:next.revision,at:Date.now(),actor,content:d.draft});
  persist(next);
  return reply({revision:next.revision});
 }
 return reply({revision:slot.revision||0});
}
const slots=new Map<string,Slot>();
function reply(data:object,status=200){return Response.json(data,{status,headers:{'Cache-Control':'no-store'}})}
export async function POST(req:Request){
 const origin=req.headers.get('origin');
 if(process.env.NODE_ENV!=='development'||!origin||new URL(origin).host!==req.headers.get('host')||req.headers.get('content-type')!=='application/json')return reply({},403);
 if(Number(req.headers.get('content-length'))>512000)return reply({},413);
 const d=await req.json().catch(()=>null);
 if(!d||typeof d!=='object')return reply({},400);
 const local=/^http:\/\/(localhost|127\.0\.0\.1):3100$/.test(origin);
 const now=Date.now();
 if(d.action==='create'&&local){

  const key=randomUUID(),admin=randomUUID();
  const qr=await groupQr(key,d.address);
  if(!qr.urls.length){slots.delete(key);return reply({},503)}
  const hasDraft=validDraft(d.draft);
  const slot:Slot={key,admin,client:'',seen:new Set(),...(hasDraft?{draft:d.draft,revision:1}:{})};
  if(hasDraft)write(key,'1.json',{revision:1,at:now,actor:'Giáo viên',content:d.draft});
  persist(slot);
  return reply({key,admin,...qr});
 }
 const slot=lookup(d.key);
 if(!slot)return reply({},410);
 if(slot.control&&(now-slot.control.beat>4000||now-slot.control.student>5000))slot.control=undefined;
 if(local&&slot.admin===d.admin){

  if(d.action==='grant'){
   if(!slot.client||!slot.activeAt||now-slot.activeAt>4000||!slot.draft||slot.control)return reply({},409);
   slot.control={grant:randomUUID(),nonce:randomUUID(),beat:now,student:now,phase:'ready',stop:false};
   return reply({grant:slot.control.grant});
  }
  if(['poll','revoke','claim'].includes(d.action)){
   const c=slot.control;
   if(!c||c.grant!==d.grant)return reply({allowed:false});
   if(d.action==='revoke'){slot.control=undefined;return reply({allowed:false})}
   c.beat=now;
   if(d.action==='claim'){
    const cmd=c.command;
    if(!cmd||cmd.id!==d.id||cmd.until<=now||cmd.revision!==slot.revision||c.stop)return reply({allowed:false});
    c.command=undefined;c.phase='starting';
    return reply({allowed:true});
   }
   if(c.stop){c.stop=false;c.command=undefined;c.phase='stopping';return reply({allowed:true,stop:true})}
   if(c.command&&(c.command.until<=now||c.command.revision!==slot.revision)){c.command=undefined;c.phase='blocked'}
   if(!c.command&&['ready','running','blocked','stopping'].includes(d.phase))c.phase=d.phase;
   return reply({allowed:true,command:c.command});
  }
  if(d.action==='history'){
   const after=Number.isSafeInteger(d.after)&&d.after>=0?d.after:0;
   const batch:Snapshot[]=[];
   let size=0;
   for(let i=after+1;i<=(slot.revision||0)&&batch.length<150;i++){
    const item=snapshot(slot.key,i);
    batch.push(item);size+=item.content.length;
    if(size>=450000)break;
   }
   return reply({batch,revision:slot.revision});
  }
  if(d.action==='restore'){
   if(slot.control||slot.revision!==d.revision)return reply({},412);
   const old=Number.isSafeInteger(d.target)&&d.target>0&&d.target<=(slot.revision||0)?snapshot(slot.key,d.target):null;
   if(!old)return reply({},404);
   return exchange(slot,{revision:d.revision,draft:old.content},'Khôi phục #'+old.revision);
  }
  if(d.action==='seed'&&!slot.client){
   if(typeof d.draft!=='string'||d.draft.length>450000)return reply({},413);
   if(!validDraft(d.draft))return reply({},422);
   const next:Slot={...slot,draft:d.draft,revision:1};
   write(slot.key,'1.json',{revision:1,at:now,actor:'Giáo viên',content:d.draft});
   persist(next);
   return reply({revision:1});
  }
  if(d.action==='edit'&&slot.draft)return exchange(slot,d,'Giáo viên');
  if(d.action==='network')return reply(await groupQr(d.key,d.address));
  if(d.action==='close'){rmSync(folder(slot.key),{recursive:true,force:true});slots.delete(d.key);return reply({closed:true})}
  if(d.action==='clear'&&slot.job?.id===d.id)persist({...slot,job:undefined});
  if(d.action==='read'||d.action==='clear')return reply({paired:!!slot.client,online:!!slot.activeAt&&now-slot.activeAt<10000,
   revision:slot.revision,id:slot.job?.id,content:d.download===slot.job?.id?slot.job?.content:undefined});
 }
 if(typeof d.client!=='string'||!/^[0-9a-f]{48}$/.test(d.client))return reply({},403);
 if(d.action==='pair'&&!slot.client){persist({...slot,client:d.client});return reply({paired:true})}
 if(slot.client!==d.client)return reply({},403);
 if(d.action==='pair')return reply({paired:true});
 if(['access','start','halt'].includes(d.action)){
  const c=slot.control;
  if(!c)return reply({allowed:false});
  if(d.action==='halt'){
   c.stop=true;c.command=undefined;c.nonce=randomUUID();c.phase='stopping';
  }
  if(d.action==='start'){
   if(c.stop||c.command||c.phase!=='ready'||d.nonce!==c.nonce||!slot.revision||slot.revision!==d.revision)return reply({},412);
   c.nonce=randomUUID();c.phase='queued';
   c.command={id:randomUUID(),revision:slot.revision,until:now+1800};
  }
  c.student=now;
  return reply({allowed:true,phase:c.phase,nonce:c.nonce});
 }
 if(d.action==='live'){
  slot.activeAt=now;
  return exchange(slot,d);
 }
 if(d.action!=='submit'||typeof d.id!=='string'||!/^[0-9a-f]{48}$/.test(d.id))return reply({},400);
 if(slot.seen.has(d.id))return reply({duplicate:true});
 if(slot.job||slot.seen.size>=200)return reply({},409);
 if(typeof d.content!=='string'||d.content.length>450000)return reply({},413);
 try{
  const file=JSON.parse(d.content);
  if(file.platform!=='GO'||typeof file.workspace!=='string'||!file.workspace.trim())return reply({},422);
 }catch{return reply({},422)}
 persist({...slot,job:{id:d.id,content:d.content},seen:new Set(slot.seen).add(d.id)});
 return reply({received:true});
}
