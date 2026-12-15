import fs from 'node:fs';
import {seatedConnections,reviewMechanics} from '../public/assembly/assembly-review.js';
const read=f=>JSON.parse(fs.readFileSync(f));
const source=read('public/library/reference/go-code-base-2-0.json');
const parts=[],catalog=read('public/assembly/parts.json'),refs=read('public/assembly/connectors.json').parts;
function add(id,k,x,y,z,rotation=[0,0,0]){
 const sku=typeof k==='number'?'228-2500-'+String(k).padStart(3,'0'):k;
 parts.push({id,sku,label:catalog.find(c=>c.id===sku).name,position:[x,y,z],rotation});
}
for(const s of [-1,1]){
 add('rail'+s,43,28.575*s,37.95,0,[90,0,-90]);
 for(const t of [-1,1]){
  add('brace'+s+'-'+t,2295,s*25.4,57,38.1*t-6.35*s,[90,0,-90*s]);
  for(const x of [19.05])add('brace-pin'+s+'-'+t+'-'+x,2268,s*x,63.35,t*44.45);
  add('corner'+s+'-'+t,2295,s*25.4,57,12.7*t-6.35*s,[90,0,-90*s]);
  for(const x of [6.35,19.05])add('deck-pin'+s+'-'+t+'-'+x,2269,s*x,69.7,t*19.05);
 }
}
add('motor','269-6690-000',-6.35,25.25,0,[-180,-90,0]);
for(const y of [18.9,31.6])for(const z of [-6.35,19.05])add('motor-pin'+y+'-'+z,2260,25.4,y,z,[0,0,90]);
add('motor-shaft',2234,22.23,25.25,0,[-90,0,90]);
add('motor-gear',2182,34.925,25.25,0,[-90,0,-90]);
add('motor-lock',143,42,25.25,0,[0,90,0]);
add('drive',124,4.7625,25.25,-38.1,[7.5,0,90]);
add('drive-gear',2182,34.925,25.25,-38.1,[7.5,0,-90]);
add('rear',124,0,25.25,63.5,[0,0,90]);
for(const s of [-1,1]){
 const x=s>0?44.45:-34.925;
 add(s>0?'wheel-L':'wheel-R',1383,x,25.25,-38.1,[7.5,0,-90*s]);
 add('lock'+s,143,x+s*6.35,25.25,-38.1,[0,90*s,0]);
 add('bearing'+s,19,s*34.925,25.25,50.8,[90,0,-90]);
 for(const y of [18.9,31.6])for(const z of [31.75,44.45])add('bearing-pin'+s+'-'+y+'-'+z,2260,31.75*s,y,z,[0,0,90]);
 add('wheel-rear'+(s>0?1:0),1384,s*41.275,25.25,63.5,[0,0,-90*s]);
 add('rear-lock'+s,143,s*47.625,25.25,63.5,[0,90*s,0]);
}
for(const z of [-44.45,44.45]){
 if(process.argv.includes('--sensors')){
  const side=Math.sign(z), eye=side<0;
  add('tie'+z,32,0,66.525,side*57.15);
  const face=eye?63.35:69.7;
  for(const x of [-6.35,6.35])add('sensor-pin'+side+'-'+x,2260,x,face,side*(x<0?57.15:69.85));
  add(eye?'eye':'bumper',eye?'269-6695-000':'269-6696-000',0,eye?63.225:75.925,side*63.5,[90*side,0,0]);
 }else add('tie'+z,3,0,66.525,z);
 for(const x of [-6.35,6.35])add('top'+z+'-'+x,2260,x,69.7,z);
}
add('deck',43,0,72.875,0,[0,90,0]);
for(const p of source.parts.filter(p=>/^(battery|brain|pin-[TU])/.test(p.id))){
 let [x,y,z]=p.position;
 add(p.id,p.sku,z,y+19.7,3.025-x,p.id==='battery'?[-90,0,0]:p.id==='brain'?[-90,0,-90]:[0,0,0]);
}
for(const part of parts) part.id=part.id.replaceAll('.', '_');
const contacts=seatedConnections(parts,refs);
console.log(reviewMechanics(parts,refs,contacts).map(i=>[i.kind,i.ids]));
console.log(parts.filter(p=>!contacts.some(c=>c.part===p.id||c.target===p.id)).map(p=>p.id));
const seen=new Set(),graph=new Map(parts.map(p=>[p.id,[]]));
for(const c of contacts){graph.get(c.part).push(c);graph.get(c.target).push({part:c.target,target:c.part,sourceRef:c.targetRef,targetRef:c.sourceRef,depth:c.depth,gap:c.gap});}
for(const p of parts.filter(p=>/^(deck-pin|brace-pin|bearing-pin|top)/.test(p.id))){
 if(new Set(graph.get(p.id).map(c=>c.target)).size<2)throw Error('Incomplete brace: '+p.id);
}
let islands=0;
for(const row of parts){if(seen.has(row.id))continue;islands++;const queue=[row.id];seen.add(row.id);
 for(const id of queue)for(const c of graph.get(id).sort((a,b)=>a.gap-b.gap)){if(seen.has(c.target))continue;seen.add(c.target);queue.push(c.target);const child=parts.find(p=>p.id===c.target);child.mate={target:id,sourceRef:c.targetRef,targetRef:c.sourceRef,depth:c.depth,twist:0,flip:false};}}

if(islands!==1)throw Error("Disconnected");
const doc={version:1,title:'Xe một động cơ · Tiến và lùi',platform:'vexgo',parts,groups:[],hideCables:true};
if(!process.argv.includes('--sensors'))fs.writeFileSync('public/library/reference/go-shuttle.json',JSON.stringify(doc,null,1));


if(process.argv.includes('--sensors')){
 const stock=read('public/assembly/kits/vexgo-269-6911.json').items;
 for(const p of parts)if(!stock[p.sku]--)throw Error('Kit '+p.label);
 doc.title='GO Shuttle · Eye & LED Bumper';
 fs.writeFileSync('public/robot-models/go-shuttle-sensors.json',JSON.stringify(doc));
 process.exit(0);
}
const row={slug:'go-shuttle',title:doc.title,platform:'vexgo',kind:'robot',course:'go-shuttle',courseName:'Xe một động cơ',note:'Chỉ tiến và lùi. Một motor truyền lực qua hai bánh răng xanh dương đến trục chung của hai bánh xám. Bản thử nghiệm CAD, chưa kiểm chứng bằng bộ thật.',parts:parts.length,electronics:3,source:'Assembly',picture:'/library/reference/go-shuttle.jpg',children:[],parents:[],subassemblyCount:0,listed:true};
fs.writeFileSync('public/robot-models/shuttle.json',JSON.stringify([row],null,1)+'\n');
const indexPath='public/library/reference/index.json',index=read(indexPath);
index.models=[row,...index.models.filter(m=>m.slug!==row.slug)];
fs.writeFileSync(indexPath,JSON.stringify(index,null,1)+'\n');
