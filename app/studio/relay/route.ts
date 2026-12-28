import {sharedRelay} from './shared';
import {mkdirSync,readFileSync,renameSync,writeFileSync,existsSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {homedir,tmpdir,networkInterfaces} from 'node:os';
import {randomUUID} from 'node:crypto';
import QRCode from 'qrcode';

function lanNetworks(){
 const list=Object.entries(networkInterfaces()).flatMap(([name,addresses])=>
  (addresses||[]).filter(a=>a.family==='IPv4'&&!a.internal&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address))
  .map(a=>({name,address:a.address})));
 return list.filter(n=>!/vEthernet|VirtualBox|VMware|WSL|Docker|Hyper-V|Tailscale|Loopback/i.test(n.name))
  .sort((a,b)=>Number(/wi-?fi|wireless|wlan/i.test(b.name))-Number(/wi-?fi|wireless|wlan/i.test(a.name)));
}
function isLocalOrigin(origin:string){
 try{
  const {hostname}=new URL(origin);
  return hostname==='localhost'||hostname==='127.0.0.1'||hostname==='::1';
 }catch{return false}
}
async function groupQr(key:string,address?:string,origin?:string){
 const lan=lanNetworks();
 const port=process.env.PORT||(origin&&isLocalOrigin(origin)?new URL(origin).port:'')||'3100';
 const networks=[...lan];
 let domainHost='';
 let domainOrigin='';
 if(origin&&!isLocalOrigin(origin)){
  try{
   domainOrigin=origin.replace(/\/$/,'');
   domainHost=new URL(domainOrigin).hostname;
   if(domainHost&&!networks.some(n=>n.address===domainHost)){
    networks.push({name:'Domain (Internet)',address:domainHost});
   }
  }catch{}
 }
 const selected=networks.find(n=>n.address===address)||lan[0]||networks[0];
 if(!selected){
  if(origin){
   const url=origin.replace(/\/$/,'')+'/brain-hub/student.html#'+key;
   return {networks:[],urls:[{url,qr:await QRCode.toDataURL(url,{width:220,margin:4})}]};
  }
  return {networks,urls:[]};
 }
 const url=(domainHost&&selected.address===domainHost)
  ?(domainOrigin+'/brain-hub/student.html#'+key)
  :('http://'+selected.address+(port?':'+port:'')+'/brain-hub/student.html#'+key);
 return {networks,urls:[{url,qr:await QRCode.toDataURL(url,{width:220,margin:4})}]};
}
type Control={grant:string,nonce:string,beat:number,student:number,phase:string,
 command?:{id:string,revision:number,until:number},stop:boolean};
type SimState={mode:'real'|'virtual',mapId:string,runId:number,stopId:number,customBoard?:unknown};
type SlideState={url:string,title?:string,at:number,follow?:boolean,page?:number};
type SlideProgress={page:number,total:number,percent:number,scrollRatio?:number,seq?:number,thumb?:string,at:number};
type MonitorFrame={thumb?:string,w?:number,h?:number,seq:number,unsupported?:boolean,stopped?:boolean,at:number};
type RtcSignal={offer?:string,answer?:string,hostIce:string[],guestIce:string[],epoch:number};
type ModeDrafts={real?:string,virtual?:string};
type Snapshot={revision:number,at:number,actor:string,content:string};
type Slot={key:string,modernBlocks?:boolean,runLocked?:boolean,control?:Control,activeAt?:number,draft?:string,revision?:number,admin:string,client:string,rehydrated?:boolean,rehydratedByStudent?:boolean,job?:{id:string,content:string},seen:Set<string>,sim?:SimState,slide?:SlideState|null,slideProgress?:SlideProgress|null,modeDrafts?:ModeDrafts,locked?:boolean,fullscreen?:boolean,studentState?:'active'|'away'|'offline',rtc?:RtcSignal,screenActive?:boolean,screenRtc?:RtcSignal,monitorWanted?:boolean,monitorFrame?:MonitorFrame|null};
function validSlide(raw:unknown):SlideState|null{
 if(!raw||typeof raw!=='object')return null;
 const obj=raw as Record<string,unknown>;
 if(typeof obj.url!=='string')return null;
 const url=obj.url.trim();
 if(!url||url.length>2048)return null;
 if(!url.startsWith('/')){
  try{const u=new URL(url);if(u.protocol!=='http:'&&u.protocol!=='https:')return null}
  catch{return null}
 }
 const title=typeof obj.title==='string'?obj.title.trim().slice(0,80):'';
 const at=Number.isFinite(Number(obj.at))?Number(obj.at):Date.now();
 const follow=Boolean(obj.follow);
 const rawPage=Number(obj.page);
 const page=Number.isInteger(rawPage)&&rawPage>=1&&rawPage<=2000?rawPage:1;
 return {url,title,at,follow,page};
}
function validSlideProgress(raw:unknown):SlideProgress|null{
 if(!raw||typeof raw!=='object')return null;
 const obj=raw as Record<string,unknown>;
 if(typeof obj.page!=='number'||!Number.isInteger(obj.page)||obj.page<1||obj.page>2000)return null;
 const total=obj.total===undefined?0:obj.total;
 if(typeof total!=='number'||!Number.isInteger(total)||total<0||total>2000)return null;
 const rawPercent=typeof obj.percent==='number'&&Number.isFinite(obj.percent)?obj.percent:(total>0?Math.round((obj.page/total)*100):0);
 const percent=Math.max(0,Math.min(100,rawPercent));
 const result:SlideProgress={page:obj.page,total,percent,at:Date.now()};
 if(typeof obj.scrollRatio==='number'&&Number.isFinite(obj.scrollRatio)){
  result.scrollRatio=Math.round(Math.max(0,Math.min(1,obj.scrollRatio))*10000)/10000;
 }
 if(typeof obj.seq==='number'&&Number.isSafeInteger(obj.seq)&&obj.seq>=0&&obj.seq<=1000000000){
  result.seq=obj.seq;
 }
 if(typeof obj.thumb==='string'&&obj.thumb.length<=60000&&(obj.thumb.startsWith('data:image/jpeg;base64,')||obj.thumb.startsWith('data:image/webp;base64,'))){
  result.thumb=obj.thumb;
 }
 return result;
}
function validMonitorFrame(raw:unknown):MonitorFrame|null{
 if(!raw||typeof raw!=='object')return null;
 const obj=raw as Record<string,unknown>;
 const seq=obj.seq===undefined?0:obj.seq;
 if(typeof seq!=='number'||!Number.isSafeInteger(seq)||seq<0||seq>1000000000)return null;
 const unsupported=Boolean(obj.unsupported);
 const stopped=Boolean(obj.stopped);
 const thumb=typeof obj.thumb==='string'&&obj.thumb.length<=90000&&(obj.thumb.startsWith('data:image/jpeg;base64,')||obj.thumb.startsWith('data:image/webp;base64,'))?obj.thumb:undefined;
 if(!thumb&&!unsupported&&!stopped)return null;
 const result:MonitorFrame={seq,at:Date.now()};
 if(thumb)result.thumb=thumb;
 if(unsupported)result.unsupported=true;
 if(stopped)result.stopped=true;
 if(typeof obj.w==='number'&&Number.isInteger(obj.w)&&obj.w>0&&obj.w<=1920)result.w=obj.w;
 if(typeof obj.h==='number'&&Number.isInteger(obj.h)&&obj.h>0&&obj.h<=1920)result.h=obj.h;
 return result;
}
const defaultSim=():SimState=>({mode:'real',mapId:'straight',runId:0,stopId:0});
const BLANK_GO_DRAFT=JSON.stringify({platform:'GO',mode:'Blocks',appVersion:'4.0.1',minVersion:'4.0.0',fileFormat:'1.2.0',sdkVersion:'20230818.11.00.00',rconfig:[],slot:1,target:'Physical',workspace:'<xml xmlns="https://developers.google.com/blockly/xml"><block type="go_events_when_started" x="20" y="20"></block></xml>'});
// Only durable lesson data crosses a restart. Hardware grants and commands stay in memory.
let resolvedDataDir:string|null=null;
function baseDataDir(){
 if(resolvedDataDir)return resolvedDataDir;
 const preferred=process.env.BRAIN_HUB_DATA_DIR||join(homedir(),'.mindx-brain-hub');
 try{
  mkdirSync(preferred,{recursive:true,mode:0o700});
  resolvedDataDir=preferred;
 }catch{
  const fallback=join(tmpdir(),'mindx-brain-hub');
  try{mkdirSync(fallback,{recursive:true,mode:0o700})}catch{}
  resolvedDataDir=fallback;
 }
 return resolvedDataDir;
}
function folder(key:string){
 return join(baseDataDir(),key);
}
const memorySnapshots=new Map<string,Map<number,Snapshot>>();
function write(key:string,name:string,value:unknown){
 if(/^\d+\.json$/.test(name)){
  const rev=Number(name.slice(0,-5));
  let map=memorySnapshots.get(key);
  if(!map){map=new Map();memorySnapshots.set(key,map)}
  map.set(rev,value as Snapshot);
 }
 try{
  const dir=folder(key);
  mkdirSync(dir,{recursive:true,mode:0o700});
  const path=join(dir,name);
  writeFileSync(path+'.tmp',JSON.stringify(value),{mode:0o600,flush:true});
  renameSync(path+'.tmp',path);
 }catch{}
}
function persist(slot:Slot){
 const {key,admin,client,revision,job,seen,sim,slide,modeDrafts,locked,fullscreen,screenActive,monitorWanted}=slot;
 write(key,'session.json',{key,modernBlocks:slot.modernBlocks!==false,runLocked:!!slot.runLocked,admin,client,revision,job,seen:[...seen],sim:sim?{mode:sim.mode,mapId:sim.mapId,runId:0,stopId:0,customBoard:sim.customBoard}:undefined,slide:slide||null,modeDrafts,locked:!!locked,fullscreen:!!fullscreen,screenActive:!!screenActive,monitorWanted:!!monitorWanted});
 slots.set(key,slot);
}
function snapshot(key:string,n:number):Snapshot|null{
 const mem=memorySnapshots.get(key)?.get(n);
 if(mem)return mem;
 try{return JSON.parse(readFileSync(join(folder(key),n+'.json'),'utf8'))}
 catch{return null}
}
function lookup(key:string){
 if(typeof key!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(key)||key.length!==36)return;
 const cached=slots.get(key);
 if(cached)return cached;
 const path=join(folder(key),'session.json');
 if(!existsSync(path))return;
 try{
  const saved=JSON.parse(readFileSync(path,'utf8'));
  const slot:Slot={...saved,key,seen:new Set<string>(Array.isArray(saved.seen)?saved.seen:[])};
  if(slot.revision){
   const snap=snapshot(key,slot.revision);
   if(snap)slot.draft=snap.content;
  }
  try{
   const spPath=join(folder(key),'slide-progress.json');
   if(existsSync(spPath)){
    const loaded=JSON.parse(readFileSync(spPath,'utf8'));
    if(loaded&&typeof loaded==='object'){
     const validated=validSlideProgress(loaded);
     if(validated){
      if(typeof loaded.at==='number'&&Number.isFinite(loaded.at))validated.at=loaded.at;
      slot.slideProgress=validated;
     }
    }
   }
  }catch{}
  try{
   const mfPath=join(folder(key),'monitor-frame.json');
   if(existsSync(mfPath)){
    const loaded=JSON.parse(readFileSync(mfPath,'utf8'));
    if(loaded&&typeof loaded==='object'){
     const validated=validMonitorFrame(loaded);
     if(validated){
      if(typeof loaded.at==='number'&&Number.isFinite(loaded.at))validated.at=loaded.at;
      slot.monitorFrame=validated;
     }
    }
   }
  }catch{}
  slots.set(key,slot);
  return slot;
 }catch{return}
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
 const mode=slot.sim?.mode||'real';
 const locked=!!slot.locked;
 if(d.revision!==revision)return reply({revision,draft:slot.draft,mode,locked});
 if(actor==='Học viên'&&locked)return reply({revision,mode,locked});
 if(d.draft!==undefined&&d.draft!==slot.draft){
  if(typeof d.draft!=='string'||d.draft.length>450000)return reply({},413);
  if(!validDraft(d.draft))return reply({},422);
  const modeDrafts:ModeDrafts={...(slot.modeDrafts||{}),[mode]:d.draft};
  const next={...slot,draft:d.draft,revision:revision+1,modeDrafts};
  write(slot.key,next.revision+'.json',{revision:next.revision,at:Date.now(),actor,content:d.draft});
  persist(next);
  return reply({revision:next.revision,mode,locked});
 }
 return reply({revision:slot.revision||0,mode,locked});
}
const slots=new Map<string,Slot>();
let cachedChallengeMaps:unknown[]|null=null;
function loadChallengeMaps(){
 if(cachedChallengeMaps)return cachedChallengeMaps;
 try{
  const raw=readFileSync(join(process.cwd(),'app','challenges','maps.json'),'utf8');
  const parsed=JSON.parse(raw);
  if(Array.isArray(parsed)){
   cachedChallengeMaps=parsed.map((m:Record<string,unknown>)=>({
    id:m.id,name:m.name,description:m.description,difficulty:m.difficulty,
    mode:m.mode,goal:m.goal,checkpoints:m.checkpoints,objects:m.objects
   }));
   return cachedChallengeMaps;
  }
 }catch{}
 return [];
}
function reply(data:object,status=200){return Response.json(data,{status,headers:{'Cache-Control':'no-store'}})}
export async function GET(){
 return Response.json({maps:loadChallengeMaps()},{headers:{'Cache-Control':'public, max-age=300'}});
}
const closedKeys=new Set<string>();
export async function POST(req:Request){
 const origin=req.headers.get('origin');
 const contentType=(req.headers.get('content-type')||'').toLowerCase();
 if(!origin||!contentType.startsWith('application/json'))return reply({},403);
 let originHost='';
 try{originHost=new URL(origin).host}catch{return reply({},403)}
 const host=req.headers.get('host')||'';
 const fwdHost=(req.headers.get('x-forwarded-host')||'').split(',')[0].trim();
 if(originHost!==host&&originHost!==fwdHost)return reply({},403);
 if(Number(req.headers.get('content-length'))>512000)return reply({},413);
 const d=await req.json().catch(()=>null);
 if(!d||typeof d!=='object')return reply({},400);
 const db=sharedRelay();
 if(!db)return handle();
 const id=d.action==='create'?randomUUID():d.key;
 if(typeof id!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(id))return reply({},400);
 try{
  for(let attempt=0;attempt<8;attempt++){
   const before=await db.load(id);
   if(before?.payload===null)return reply({closed:true},410);
   if(!before&&d.action!=='create'&&d.action!=='rehydrate'&&d.action!=='student_rehydrate')return reply({},410);
   if(before){
    const restored=JSON.parse(before.payload!);
    restored.seen=new Set(restored.seen);
    restored.monitorFrame=slots.get(id)?.monitorFrame;
    slots.set(id,restored);
   }else slots.delete(id);
   // All state transitions are synchronous except QR generation for new groups
   // and read-only network discovery. Capture the result before yielding.
   const pending=handle(id);
   if(d.action==='network')return pending;
   if(d.action==='create')await pending;
   const current=slots.get(id);
   const payload=current?JSON.stringify({...current,monitorFrame:undefined,seen:[...current.seen]}):null;
   const result=await pending;
   if(!result.ok||payload===before?.payload)return result;
   if(await db.commit(id,before,payload))return result;
   if(attempt<7)await new Promise(r=>setTimeout(r,15+Math.floor(Math.random()*35)));
  }
  return reply({},503);
 }catch(error){
  console.error('Brain Hub shared session unavailable',error instanceof Error?error.message:'');
  return reply({},503);
 }
 async function handle(newKey?:string):Promise<Response>{
 const now=Date.now();
 if(d.action==='create'){

  const key=newKey||randomUUID(),admin=randomUUID();
  const qr=await groupQr(key,d.address,origin!);
  if(!qr.urls.length){slots.delete(key);return reply({},503)}
  const hasDraft=validDraft(d.draft);
  const initMode=d.mode==='virtual'?'virtual':'real';
  const initMap=typeof d.mapId==='string'&&/^[a-z0-9-]{1,64}$/.test(d.mapId)?d.mapId:'straight';
  const initSim:SimState={mode:initMode,mapId:initMap,runId:0,stopId:0,...(d.customBoard&&typeof d.customBoard==='object'?{customBoard:d.customBoard}:{})};
  const modeDrafts:ModeDrafts={};
  if(hasDraft)modeDrafts[initMode]=d.draft;
  if(validDraft(d.otherDraft))modeDrafts[initMode==='virtual'?'real':'virtual']=d.otherDraft;
  const slot:Slot={key,modernBlocks:d.modernBlocks!==false,runLocked:!!d.runLocked,locked:!!d.locked,fullscreen:!!d.fullscreen,monitorWanted:!!d.monitorWanted,admin,client:'',seen:new Set(),sim:initSim,slide:validSlide(d.slide),modeDrafts,...(hasDraft?{draft:d.draft,revision:1}:{})};
  if(hasDraft)write(key,'1.json',{revision:1,at:now,actor:'Giáo viên',content:d.draft});
  persist(slot);
  return reply({key,admin,...qr});
 }
 if(d.action==='rehydrate'){
  if(typeof d.key!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(d.key))return reply({},400);
  if(typeof d.admin!=='string'||d.admin.length<16||closedKeys.has(d.key))return reply({},410);
  let existing=db?slots.get(d.key):lookup(d.key);
  if(existing&&existing.admin&&existing.admin!==d.admin)return reply({},403);
  if(existing&&!existing.admin&&existing.rehydratedByStudent){
   existing.admin=d.admin;existing.rehydratedByStudent=false;persist(existing);
  }
  if(!existing){
   const hasDraft=validDraft(d.draft);
   const mode=d.mode==='virtual'?'virtual':'real';
   const mapId=typeof d.mapId==='string'&&/^[a-z0-9-]{1,64}$/.test(d.mapId)?d.mapId:'straight';
   const sim:SimState={mode,mapId,runId:0,stopId:0,...(d.customBoard&&typeof d.customBoard==='object'?{customBoard:d.customBoard}:{})};
   const modeDrafts:ModeDrafts={};
   if(hasDraft)modeDrafts[mode]=d.draft;
   existing={
    key:d.key,modernBlocks:d.modernBlocks!==false,admin:d.admin,client:typeof d.client==='string'?d.client:'',rehydrated:true,seen:new Set(),
    sim,slide:validSlide(d.slide),modeDrafts,runLocked:!!d.runLocked,locked:!!d.locked,fullscreen:!!d.fullscreen,monitorWanted:!!d.monitorWanted,screenActive:!!d.screenActive,
    ...(hasDraft?{draft:d.draft,revision:Math.max(1,Number(d.revision)||1)}:{})
   };
   if(hasDraft)write(d.key,existing.revision+'.json',{revision:existing.revision,at:now,actor:'Giáo viên',content:d.draft});
   persist(existing);
  }
  return reply({ok:true,revision:existing.revision||0});
 }
 if(d.action==='student_rehydrate'){
  if(typeof d.key!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(d.key))return reply({},400);
  if(typeof d.client!=='string'||!/^[0-9a-f]{48}$/.test(d.client))return reply({},403);
  if(closedKeys.has(d.key))return reply({closed:true},410);
  let existing=db?slots.get(d.key):lookup(d.key);
  if(existing){
   if(!existing.client&&existing.rehydrated){existing.client=d.client;existing.rehydrated=false;persist(existing)}
   if(existing.client!==d.client)return reply({},403);
   return reply({ok:true,revision:existing.revision||0});
  }
  const hasDraft=validDraft(d.draft);
  const rev=hasDraft?Math.max(1,Number(d.revision)||1):0;
  const restored:Slot={
   key:d.key,modernBlocks:true,admin:'',client:d.client,rehydratedByStudent:true,activeAt:now,studentState:'active',
   seen:new Set(),sim:defaultSim(),modeDrafts:hasDraft?{real:d.draft}:{},
   ...(hasDraft?{draft:d.draft,revision:rev}:{})
  };
  if(hasDraft)write(d.key,rev+'.json',{revision:rev,at:now,actor:'Học viên',content:d.draft});
  persist(restored);
  return reply({ok:true,revision:rev});
 }
 const slot=db?slots.get(d.key):lookup(d.key);
 if(!slot)return reply({closed:closedKeys.has(d.key)},410);
 if(slot.control&&(now-slot.control.beat>4000||now-slot.control.student>5000))slot.control=undefined;
 if(!slot.admin&&slot.rehydratedByStudent&&typeof d.admin==='string'&&/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(d.admin)){
  slot.admin=d.admin;slot.rehydratedByStudent=false;persist(slot);
 }
 if(slot.admin&&slot.admin===d.admin){

  if(d.action==='block_style'){
   if(typeof d.modernBlocks!=='boolean')return reply({},400);
   slot.modernBlocks=d.modernBlocks;
   persist(slot);
   return reply({ok:true});
  }
  if(d.action==='run_lock'){
   if(typeof d.locked!=='boolean')return reply({},400);
   if(d.locked)slot.control=undefined;
   slot.runLocked=d.locked;
   persist(slot);
   return reply({runLocked:slot.runLocked});
  }
  if(d.action==='grant'){
   if(slot.runLocked||slot.locked||slot.sim?.mode==='virtual'||!slot.client||!slot.activeAt||now-slot.activeAt>18000||!slot.draft||slot.control)return reply({},409);
   slot.control={grant:randomUUID(),nonce:randomUUID(),beat:now,student:now,phase:'ready',stop:false};
   return reply({grant:slot.control.grant});
  }
  if(['poll','revoke','claim'].includes(d.action)){
   const c=slot.control;
   if(!c||c.grant!==d.grant)return reply({allowed:false});
   if(d.action==='revoke'){slot.control=undefined;return reply({allowed:false})}
   if(!db||now-c.beat>=850||d.action==='claim')c.beat=now;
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
    if(!item)continue;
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
  if(d.action==='edit')return slot.draft?exchange(slot,d,'Giáo viên'):reply({revision:0});
  if(d.action==='mode'){
   const prev=slot.sim||defaultSim();
   const mode=d.mode==='virtual'?'virtual':'real';
   const mapId=typeof d.mapId==='string'&&/^[a-z0-9-]{1,64}$/.test(d.mapId)?d.mapId:prev.mapId;
   const customBoard=mapId.startsWith('custom-')?(d.customBoard&&typeof d.customBoard==='object'?d.customBoard:prev.customBoard):undefined;
   const sim:SimState={...prev,mode,mapId,customBoard};
   if(mode==='virtual')slot.control=undefined;
   const modeDrafts:ModeDrafts={...(slot.modeDrafts||{})};
   if(mode!==prev.mode){
    const prevContent=validDraft(d.currentDraft)?d.currentDraft:slot.draft;
    if(prevContent)modeDrafts[prev.mode]=prevContent;
    const nextDraft=modeDrafts[mode]||BLANK_GO_DRAFT;
    modeDrafts[mode]=nextDraft;
    const nextRev=(slot.revision||0)+1;
    const nextSlot:Slot={...slot,sim,draft:nextDraft,revision:nextRev,modeDrafts};
    write(slot.key,nextRev+'.json',{revision:nextRev,at:now,actor:mode==='virtual'?'Chế độ mô hình ảo':'Chế độ thực tế',content:nextDraft});
    persist(nextSlot);
    return reply({sim,revision:nextRev,draft:nextDraft});
   }
   persist({...slot,sim,modeDrafts});
   return reply({sim,revision:slot.revision||0});
  }
  if(d.action==='sim_run'||d.action==='sim_stop'){
   const prev=slot.sim||defaultSim();
   const nextRun=d.action==='sim_run'?Math.max(prev.runId+1,Number.isInteger(d.runId)?Number(d.runId):0):prev.runId;
   const nextStop=d.action==='sim_stop'?Math.max(prev.stopId+1,Number.isInteger(d.stopId)?Number(d.stopId):0):prev.stopId;
   const sim:SimState={...prev,mode:'virtual',runId:nextRun,stopId:nextStop};
   slot.sim=sim;
   slots.set(slot.key,slot);
   return reply({sim});
  }
  if(d.action==='lock'){
   const locked=!!d.locked;
   if(locked)slot.control=undefined;
   persist({...slot,locked});
   return reply({locked});
  }
  if(d.action==='fullscreen'){
   const fullscreen=!!d.fullscreen;
   persist({...slot,fullscreen});
   return reply({fullscreen});
  }
  if(d.action==='slide'){
   const slide=d.slide?validSlide(d.slide):null;
   if(d.slide&&!slide)return reply({},422);
   const prevUrl=slot.slide?.url||'';
   const nextUrl=slide?.url||'';
   const resetProgress=!slide||prevUrl!==nextUrl;
   const slideProgress=resetProgress?null:(slot.slideProgress||null);
   if(resetProgress){
    try{rmSync(join(folder(slot.key),'slide-progress.json'),{force:true})}catch{}
   }
   persist({...slot,slide,slideProgress});
   return reply({slide});
  }
  if(d.action==='broadcast'){
   if(typeof d.draft!=='string'||d.draft.length>450000)return reply({},413);
   if(!validDraft(d.draft))return reply({},422);
   const mode=slot.sim?.mode||'real';
   const modeDrafts:ModeDrafts={...(slot.modeDrafts||{}),[mode]:d.draft};
   const nextRev=(slot.revision||0)+1;
   const nextSlot:Slot={...slot,draft:d.draft,revision:nextRev,modeDrafts};
   write(slot.key,nextRev+'.json',{revision:nextRev,at:now,actor:'Giáo viên phát bài',content:d.draft});
   persist(nextSlot);
   return reply({revision:nextRev});
  }
  if(d.action==='rtc_host'){
   if(d.reset||!slot.rtc)slot.rtc={hostIce:[],guestIce:[],epoch:(slot.rtc?.epoch||0)+1};
   const rtc=slot.rtc;
   if(typeof d.offer==='string'&&d.offer.length<16000)rtc.offer=d.offer;
   if(Array.isArray(d.ice)){
    for(const c of d.ice.slice(0,24))if(typeof c==='string'&&c.length<2000&&!rtc.hostIce.includes(c))rtc.hostIce.push(c);
   }
   slots.set(slot.key,slot);
   return reply({answer:rtc.answer||'',ice:rtc.guestIce,epoch:rtc.epoch});
  }
  if(d.action==='screen'){
   const active=!!d.active;
   slot.screenActive=active;
   if(!active)slot.screenRtc=undefined;
   persist(slot);
   return reply({screenActive:active});
  }
  if(d.action==='monitor'){
   const enabled=!!d.enabled;
   slot.monitorWanted=enabled;
   if(!enabled){
    slot.monitorFrame=null;
    try{rmSync(join(folder(slot.key),'monitor-frame.json'),{force:true})}catch{}
   }
   persist(slot);
   return reply({monitorWanted:enabled});
  }
  if(d.action==='rtc_screen_host'){
   if(d.reset||!slot.screenRtc)slot.screenRtc={hostIce:[],guestIce:[],epoch:(slot.screenRtc?.epoch||0)+1};
   slot.screenActive=true;
   const srtc=slot.screenRtc;
   if(typeof d.offer==='string'&&d.offer.length<32000)srtc.offer=d.offer;
   if(Array.isArray(d.ice)){
    for(const c of d.ice.slice(0,32))if(typeof c==='string'&&c.length<2000&&!srtc.hostIce.includes(c))srtc.hostIce.push(c);
   }
   slots.set(slot.key,slot);
   return reply({answer:srtc.answer||'',ice:srtc.guestIce,epoch:srtc.epoch});
  }
  if(d.action==='network')return reply(await groupQr(d.key,d.address,origin!));
  if(d.action==='close'){
   closedKeys.add(d.key);
   if(closedKeys.size>500){const first=closedKeys.values().next().value;if(first)closedKeys.delete(first)}
   memorySnapshots.delete(d.key);
   try{rmSync(folder(slot.key),{recursive:true,force:true})}catch{}
   slots.delete(d.key);
   return reply({closed:true});
  }
  if(d.action==='clear'&&slot.job?.id===d.id)persist({...slot,job:undefined});
  if(d.action==='read'||d.action==='clear'){
   const alive=!!slot.activeAt&&now-slot.activeAt<18000&&slot.studentState!=='offline';
   const studentState=slot.studentState==='offline'||!alive?'offline':(slot.studentState==='away'?'away':'active');
   return reply({paired:!!slot.client,pairedClient:slot.client,runLocked:!!slot.runLocked,online:alive,studentState,
    revision:slot.revision,id:slot.job?.id,content:d.download===slot.job?.id?slot.job?.content:undefined,sim:slot.sim||defaultSim(),slide:slot.slide||null,slideProgress:slot.slideProgress||null,locked:!!slot.locked,fullscreen:!!slot.fullscreen,screenActive:!!slot.screenActive,modernBlocks:slot.modernBlocks!==false,monitorWanted:!!slot.monitorWanted,monitorFrame:slot.monitorFrame||null});
  }
 }
 if(typeof d.client!=='string'||!/^[0-9a-f]{48}$/.test(d.client))return reply({},403);
 if(d.action==='pair'&&!slot.client){persist({...slot,client:d.client,rehydrated:false});return reply({paired:true,modernBlocks:slot.modernBlocks!==false})}
 if(!slot.client&&slot.rehydrated){slot.client=d.client;slot.rehydrated=false;persist(slot)}
 if(slot.client!==d.client)return reply({},403);
 if(d.action==='pair')return reply({paired:true,modernBlocks:slot.modernBlocks!==false});
 if(['access','start','halt'].includes(d.action)){
  const sim=slot.sim||defaultSim();
  const locked=!!slot.locked;
  const c=slot.control;
  // The access request is authenticated by the paired student's client token.
  // Throttle DB heartbeat writes in shared mode to avoid multi-group CAS contention.
  const beatGap=db?4000:1200;
  if(!slot.activeAt||now-slot.activeAt>=beatGap)slot.activeAt=now;
  if(!c||locked||slot.runLocked)return reply({allowed:false,runLocked:!!slot.runLocked,sim,slide:slot.slide||null,locked,fullscreen:!!slot.fullscreen,screenActive:!!slot.screenActive,modernBlocks:slot.modernBlocks!==false,monitorWanted:!!slot.monitorWanted});
  if(d.action==='halt'){
   c.stop=true;c.command=undefined;c.nonce=randomUUID();c.phase='stopping';
  }
  if(d.action==='start'){
   if(c.stop||c.command||c.phase!=='ready'||d.nonce!==c.nonce||!slot.revision||slot.revision!==d.revision)return reply({},412);
   c.nonce=randomUUID();c.phase='queued';
   c.command={id:randomUUID(),revision:slot.revision,until:now+1800};
  }
  if(!db||now-c.student>=1000||d.action!=='access')c.student=now;
  return reply({allowed:true,phase:c.phase,nonce:c.nonce,sim,slide:slot.slide||null,locked,fullscreen:!!slot.fullscreen,screenActive:!!slot.screenActive,modernBlocks:slot.modernBlocks!==false,monitorWanted:!!slot.monitorWanted});
 }
 if(d.action==='rtc_guest'){
  const rtc=slot.rtc;
  if(!rtc)return reply({offer:'',ice:[],epoch:0});
  if(typeof d.answer==='string'&&d.answer.length<16000)rtc.answer=d.answer;
  if(Array.isArray(d.ice)){
   for(const c of d.ice.slice(0,24))if(typeof c==='string'&&c.length<2000&&!rtc.guestIce.includes(c))rtc.guestIce.push(c);
  }
  slots.set(slot.key,slot);
  return reply({offer:rtc.offer||'',ice:rtc.hostIce,epoch:rtc.epoch});
 }
 if(d.action==='rtc_screen_guest'){
  const srtc=slot.screenRtc;
  if(!slot.screenActive||!srtc)return reply({offer:'',ice:[],epoch:0,active:!!slot.screenActive});
  if(typeof d.answer==='string'&&d.answer.length<32000)srtc.answer=d.answer;
  if(Array.isArray(d.ice)){
   for(const c of d.ice.slice(0,32))if(typeof c==='string'&&c.length<2000&&!srtc.guestIce.includes(c))srtc.guestIce.push(c);
  }
  slots.set(slot.key,slot);
  return reply({offer:srtc.offer||'',ice:srtc.hostIce,epoch:srtc.epoch,active:true});
 }
 if(d.action==='presence'){
  const st=d.state==='away'||d.state==='offline'?'offline'===d.state?'offline':'away':'active';
  slot.studentState=st;
  if(st!=='offline')slot.activeAt=now;
  slots.set(slot.key,slot);
  return reply({ok:true,studentState:st});
 }
 if(d.action==='slide_progress'){
  const rawProgress=d.progress??d;
  const progress=validSlideProgress(rawProgress);
  if(!progress)return reply({},422);
  progress.at=now;
  const prev=slot.slideProgress;
  const staleSeq=prev&&prev.seq!==undefined&&progress.seq!==undefined&&progress.seq<prev.seq&&now-prev.at<3000;
  if(!staleSeq){
   if(progress.thumb===undefined&&prev?.thumb&&prev.page===progress.page&&!(rawProgress&&typeof rawProgress==='object'&&'thumb' in rawProgress&&(rawProgress as Record<string,unknown>).thumb!==undefined)){
    progress.thumb=prev.thumb;
   }
   slot.slideProgress=progress;
   write(slot.key,'slide-progress.json',slot.slideProgress);
  }
  slot.activeAt=now;
  if(slot.studentState==='offline')slot.studentState='active';
  slots.set(slot.key,slot);
  return reply({ok:true});
 }
 if(d.action==='monitor_frame'){
  const frame=validMonitorFrame(d.frame??d);
  if(!frame)return reply({},422);
  frame.at=now;
  const prev=slot.monitorFrame;
  const staleSeq=prev&&!frame.stopped&&!frame.unsupported&&frame.seq<prev.seq&&now-prev.at<3000;
  if(!staleSeq){
   slot.monitorFrame=frame;
   write(slot.key,'monitor-frame.json',frame);
  }
  slot.activeAt=now;
  if(slot.studentState==='offline')slot.studentState='active';
  slots.set(slot.key,slot);
  return reply({ok:true});
 }
 if(d.action==='live'){
  const liveGap=db?4000:1500;
  if(!slot.activeAt||now-slot.activeAt>=liveGap)slot.activeAt=now;
  if(slot.studentState==='offline')slot.studentState='active';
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
}
