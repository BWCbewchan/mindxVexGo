import fs from 'node:fs';
import {seatedConnections, reviewMechanics} from '../public/assembly/assembly-review.js';
const read=file=>JSON.parse(fs.readFileSync(file));
const doc=read('public/library/reference/go-code-base-2-0-eye-forward.json');
const led=read('public/library/reference/go-code-base-2-0-led-bumper-top.json').parts.at(-1);
led.id='led';
delete led.mate;
doc.parts.push(led);
for(const p of doc.parts.filter(p=>['mount-64','mount-68'].includes(p.id))){
 p.sku='228-2500-2261';p.label='Green Pin';p.rotation=[180,0,0];
 delete p.mate;
}
const refs=read('public/assembly/connectors.json').parts;
const contacts=seatedConnections(doc.parts,refs);
for(const id of ['mount-64','mount-68','led']){
 const links=contacts.filter(c=>[c.part,c.target].includes(id));
 if(links.length<(id==='led'?2:3))throw Error('Missing support '+id);
 const c=links.find(c=>id==='led'?c.part===id:c.part==='mount-60');
 doc.parts.find(p=>p.id===id).mate={target:id==='led'?c.target:c.part,sourceRef:id==='led'?c.sourceRef:c.targetRef,targetRef:id==='led'?c.targetRef:c.sourceRef,depth:c.depth,twist:0,flip:false};
}
const stock=read('public/assembly/kits/vexgo-269-6911.json').items;
for(const p of doc.parts)if(!stock[p.sku]--)throw Error('Kit '+p.label);
const issues=reviewMechanics(doc.parts,refs,contacts);
if(issues.length)throw Error(JSON.stringify(issues.map(i=>[i.kind,i.ids])));
doc.title='Code Base 2.0 · Eye Forward & LED Bumper';
fs.writeFileSync('public/robot-models/go-eye-led.json',JSON.stringify(doc));
