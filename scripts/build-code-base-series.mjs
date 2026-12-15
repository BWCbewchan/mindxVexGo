import fs from 'node:fs';
import {seatedConnections} from '../public/assembly/assembly-review.js';
const read=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
const write=(file,data)=>fs.writeFileSync(file,JSON.stringify(data,null,1)+'\n');
const dir='public/library/reference/';
const catalog=read('public/assembly/parts.json');
const refs=read('public/assembly/connectors.json').parts;
const series=['','LED Bumper Top','Eye Down','Eye Forward','Eye + Electromagnet','','Front LED Bumper','Pen Holder'].map((feature,i)=>{
 const title=(i>=5?'Super ':'')+'Code Base 2.0'+(feature?' - '+feature:'');
 const slug='go-'+title.toLowerCase().replace(/[^a-z0-9]+/g,'-');
 const model=read('scripts/robot-models/code-base-2.project.json');
 model.title=title;
 const parts=model.parts;
 // Seat the power stack on the inner beam row, freeing the outer row for accessories.
 for(const p of parts)if(/^(pin-[TU]|battery|brain)/.test(p.id))p.position[2]+=12.7;
 function add(code,x,y,z,rotation=[0,0,0]){
  const sku=typeof code==='number'?'228-2500-'+String(code).padStart(3,'0'):'269-'+code+'-000';
  parts.push({id:'mount-'+parts.length,sku,label:catalog.find(p=>p.id===sku).name,position:[3.02506+x,y,z],rotation});
 }
 const pin=(...args)=>add(2260,...args);
 if(i>0&&i<4){
  add(5,0,59.525,-31.75);
  for(const s of [-1,1]){
   pin(19.05*s,56.35,-31.75);
   add(2261,31.75*s,62.7,-31.75);
   add(145,6.35*s,65.875,-31.75,s>0?[0,90,0]:[180,-90,0]);
   pin(6.35*s,62.7,-31.75);
   if(i===1)pin(6.35*s,69.05,-44.45);
   if(i===2)add(2269,6.35*s,62.7,-44.45);
  }
  if(i===1)add('6696',0,75.275,-38.1,[90,0,0]);
  if(i===2)add('6695',0,50,-50.8,[-90,0,0]);
  if(i===3){
   add(2295,-6.35,62.7,-44.45,[0,180,0]);
   for(const s of [-1,1])pin(s*6.35,50+s*6.35,-50.8,[90,0,0]);
   add('6695',0,50,-50.8);
  }
 }
 if(i>=4){
  for(const s of [-1,1]){
   add(1140,s*25.4,59.525,-38.1);
   for(const x of [19.05,31.75])add(2261,x*s,62.7,-31.75);
   add(150,s*6.35,65.875,-31.75,[180,0,s>0?180:0]);
   add(2271,s*19.05,56.35,-44.45);
   add(143,s*19.05,27.775,-44.45,[90,0,0]);
   pin(s*6.35,62.7,-69.85);
   pin(s*6.35,62.7,(i===5||i===7)?-50.8-s*6.35:-44.45);
   if(i>=5){
    for(const y of [30.95,43.65])pin(s*50.8,y,-44.45,[0,0,90]);
    add(2295,s*44.45,24.6,s>0?-44.45:-57.15,[180,90*s,0]);
    add(148,s*44.45,21.425,-57.15,[180,-45*s,s>0?0:180]);
   }
   if(i===5||i===7)pin(s*6.35,69.05,-50.8+s*6.35);
  }
  add('6695',0,62.575,-50.8,[-90,0,0]);
  add('6702',0,59.525,-76.2,[-90,0,0]);
  if(i===5||i===7)add('6696',0,75.275,-50.8,[90,0,0]);
  if(i===6){
   add(2295,6.35,69.05,-82.55,[180,0,0]);
   for(const s of [-1,1])pin(6.35*s,81.75+s*6.35,-88.9,[90,0,0]);
   add('6696',0,81.75,-88.9);
  }
  if(i===7){
   for(const s of [-1,1]){
    pin(s*6.35,69.05,-82.55);
    add(145,s*6.35,72.225,-82.55,[180,0,s>0?0:180]);
   }
  }
 }
 const edges=seatedConnections(parts,refs,.5);
 const linked=new Set([parts[0].id]);
 for(const p of parts)if(/^pin-[TU]|^(brain|battery)$/.test(p.id))delete p.mate;
 for(let k=0;k<parts.length;k++){
  const size=linked.size;
  for(const p of parts){
   if(linked.has(p.id))continue;
   if(p.mate){if(linked.has(p.mate.target))linked.add(p.id);continue}
   const c=edges.find(c=>c.part===p.id&&linked.has(c.target)||c.target===p.id&&linked.has(c.part));
   if(!c)continue;
   const rev=c.target===p.id;
   p.mate={target:rev?c.part:c.target,sourceRef:rev?c.targetRef:c.sourceRef,targetRef:rev?c.sourceRef:c.targetRef,depth:c.depth,twist:0,flip:false};
   linked.add(p.id);
  }
  if(size===linked.size)break;
 }
 console.log(slug,parts.length,parts.filter(p=>!linked.has(p.id)).map(p=>p.id));
 write(dir+slug+'.json',model);
 return {slug,title,platform:'vexgo',kind:'robot',course:'go-code-base',courseName:'Code Base 2.0',note:(i>=6?'Giá gắn phỏng dựng · ':'')+'Khung ba bánh · '+(feature||'Hai động cơ')+'. '+(i>=5?'Dùng chốt đỏ ở càng trước. ':'')+(i>=4?'Cần kiểm tra hai vòng chặn trên trụ cam.':'Kiểm tra khớp trước khi lắp thật.'),parts:parts.length,electronics:parts.filter(p=>p.sku.startsWith('269')).length,source:'VEX GO · builds.vex.com/go',picture:'/library/reference/'+slug+'.jpg',children:[],parents:[],subassemblyCount:0,listed:true};
});
write('public/robot-models/code-base.json',series);
const index=read(dir+'index.json');
index.models=[...series,...index.models.filter(m=>m.course!=='go-code-base')];
write(dir+'index.json',index);
