import fs from 'node:fs';
import {seatedConnections,reviewMechanics} from '../public/assembly/assembly-review.js';
const read=f=>JSON.parse(fs.readFileSync(f));
const source=read('public/library/reference/go-code-base-2-0.json');
const variants=['','LED Bumper Top','Eye Down','Eye Forward','Eye + Electromagnet','Super'];
const rows=variants.map((feature,i)=>{
const title=i===5?'Super Code Base':'Code Base'+(feature?' - '+feature:'');
const slug='go-'+title.toLowerCase().replace(/[^a-z0-9]+/g,'-');
const parts=[],catalog=read('public/assembly/parts.json'),refs=read('public/assembly/connectors.json').parts;
function add(id,k,x,y,z,rotation=[0,0,0]){
 const sku=typeof k==='number'?'228-2500-'+String(k).padStart(3,'0'):k;
 parts.push({id,sku,label:catalog.find(c=>c.id===sku).name,position:[x,y,z],rotation});
}
for(const s of [1,-1]){
 const side=s===1?'L':'R';
 for(const p of source.parts.filter(p=>['motor','shaft','wheel','collar'].includes(p.id.split('-')[0])&&p.id.endsWith('-'+side))){
   add(p.id,p.sku,p.position[0]-3.02509,p.position[1],0,p.rotation);
 }
 add('plate'+side,43,s*53.975,50,25.4,[90,0,-90]);
 for(const y of [30.95,43.65])for(const z of [-6.35,19.05])add('mp'+side+y+'-'+z,2260,s*50.8,y,z,[0,0,90]);
 add('wheel-F'+side,1384,s*60.325,37.3,50.8,[0,0,-90*s]);
 add('axle'+side,2260,s*57.15,37.3,50.8,[0,0,90]);
 add('upper'+side,2295,s*50.8,69.05,38.1+6.35*s,[-90,0,-90*s]);
 add('rear'+side,2295,s*44.45,50,63.5-6.35*s,[0,90*s,0]);
 add('blue'+side,2296,s*44.45,56.35,6.35*s,[0,90*s,180]);
 for(const dz of [-6.35,6.35]){
   add('rp'+side+dz,2260,s*50.8,30.95,63.5+dz,[0,0,90]);
   add('bp'+side+dz,2260,s*50.8,69.05,dz,[0,0,90]);
   add('brain-pin'+side+dz,2260,s*31.75,75.4,38.1+dz);
 }
 for(const z of [6.35,69.85])add('bat-pin'+side+z,2260,s*19.05,56.35,z);
}
for(const y of [30.95,43.65])add('link'+y,2260,0,y,19.05,[0,0,90]);
for(const z of [0,63.5])add('beam'+z,23,0,53.175,z);
add('battery','269-6686-000',0,75.698,38.1,[-90,0,0]);
add('brain','269-6685-000',0,88.1,38.1,[-90,0,0]);
const mount=(sku,x,y,z,rot)=>add('mount-'+parts.length,typeof sku==='string'?'269-'+sku+'-000':sku,x,y,z+25.4,rot);
 const pin=(...args)=>mount(2260,...args);
 if(i>0&&i<4){
  mount(5,0,59.525,-31.75);
  for(const s of [-1,1]){
   pin(19.05*s,56.35,-31.75);
   mount(2261,31.75*s,62.7,-31.75);
   mount(145,6.35*s,65.875,-31.75,s>0?[0,90,0]:[180,-90,0]);
   pin(6.35*s,62.7,-31.75);
   if(i===1)pin(6.35*s,69.05,-44.45);
   if(i===2)mount(2269,6.35*s,62.7,-44.45);
  }
  if(i===1)mount('6696',0,75.275,-38.1,[90,0,0]);
  if(i===2)mount('6695',0,50,-50.8,[-90,0,0]);
  if(i===3){
   mount(2295,-6.35,62.7,-44.45,[0,180,0]);
   for(const s of [-1,1])pin(s*6.35,50+s*6.35,-50.8,[90,0,0]);
   mount('6695',0,50,-50.8);
  }
 }
 if(i>=4){
  for(const s of [-1,1]){
   mount(1140,s*25.4,59.525,-38.1);
   for(const x of [19.05,31.75])mount(2261,x*s,62.7,-31.75);
   mount(150,s*6.35,65.875,-31.75,[180,0,s>0?180:0]);
   mount(2271,s*19.05,56.35,-44.45);

   pin(s*6.35,62.7,-69.85);
   pin(s*6.35,62.7,i===5?-50.8-s*6.35:-44.45);
   if(i>=4){
    for(const y of [30.95,43.65])pin(s*50.8,y,-44.45,[0,0,90]);
    mount(2295,s*44.45,24.6,s>0?-44.45:-57.15,[180,90*s,0]);
    mount(148,s*44.45,21.425,-57.15,[180,-45*s,s>0?0:180]);
   }
   if(i===5)pin(s*6.35,69.05,-50.8+s*6.35);
  }
  mount('6695',0,62.575,-50.8,[-90,0,0]);
  mount('6702',0,59.525,-76.2,[-90,0,0]);
  if(i===5)mount('6696',0,75.275,-50.8,[90,0,0]);
 }
for(const part of parts) part.id=part.id.replaceAll('.', '_');
const contacts=seatedConnections(parts,refs);
console.log(reviewMechanics(parts,refs,contacts).map(i=>[i.kind,i.ids]));
console.log(parts.filter(p=>!contacts.some(c=>c.part===p.id||c.target===p.id)).map(p=>p.id));
const seen=new Set(),graph=new Map(parts.map(p=>[p.id,[]]));
for(const c of contacts){graph.get(c.part).push(c);graph.get(c.target).push({part:c.target,target:c.part,sourceRef:c.targetRef,targetRef:c.sourceRef,depth:c.depth,gap:c.gap});}
let islands=0;
for(const row of parts){if(seen.has(row.id))continue;islands++;const queue=[row.id];seen.add(row.id);
 for(const id of queue)for(const c of graph.get(id).sort((a,b)=>a.gap-b.gap)){if(seen.has(c.target))continue;seen.add(c.target);queue.push(c.target);const child=parts.find(p=>p.id===c.target);child.mate={target:id,sourceRef:c.targetRef,targetRef:c.sourceRef,depth:c.depth,twist:0,flip:false};}}

console.log(slug,islands,parts.length);if(islands!==1)throw Error('Check frame connectivity and inventory');
const doc={version:1,title,platform:'vexgo',parts,groups:[],hideCables:true};
fs.writeFileSync('public/library/reference/'+slug+'.json',JSON.stringify(doc,null,1));


const row={slug,title:doc.title,platform:'vexgo',kind:'robot',course:'go-classic',courseName:'Code Base',note:'Khung bốn bánh, hai động cơ, Brain và Battery. Phỏng dựng theo Code Base Rev 3. Chưa thử với bộ thật. Cần kiểm tra chốt động cơ, bánh xanh và chân thiết bị nếu có.',parts:parts.length,electronics:parts.filter(p=>p.sku.startsWith('269-')).length,source:'VEX GO Code Base Rev 3',picture:'/library/reference/'+slug+'.jpg',children:[],parents:[],subassemblyCount:0,listed:true};
return row;
});
fs.writeFileSync('public/robot-models/classic.json',JSON.stringify(rows,null,1)+'\n');
const indexPath='public/library/reference/index.json',index=read(indexPath);
index.models=[...rows,...index.models.filter(m=>m.course!=='go-classic')];
fs.writeFileSync(indexPath,JSON.stringify(index,null,1)+'\n');
