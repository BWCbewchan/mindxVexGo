import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
globalThis.location={href:'http://localhost/assembly/iq/editor.html'};
const {nearestMate,matingPose,keyedRollError}=await import('../public/assembly/mating.js');
const {nearestAssemblyMate}=await import('../public/assembly/assembly-mating.js');
const {driveBorePriority,compatibleReferences}=await import('../public/assembly/connector-policy.js');
for(const dir of ['iq/','']){
 const refs=JSON.parse(readFileSync('public/assembly/'+dir+'connectors.json')).parts;
 const catalog=JSON.parse(readFileSync('public/assembly/'+dir+'parts.json'));
 const shaft={id:'s',sku:dir?'228-2500-261':'228-2500-124',position:[34,20,45],rotation:[12,25,-48]};
 const tip=refs[shaft.sku].find(r=>r.kind==='pin'&&r.profile==='square-drive');
 let count=0;
 for(const {id:sku,name} of catalog){
  if(!/Gear|Wheel|Pulley|Sprocket|Hub|Motor$/i.test(name))continue;
  const rows=refs[sku]||[];
  const bore=rows.find(r=>compatibleReferences(tip,r,shaft.sku,sku)&&driveBorePriority(tip,r,sku,rows)>0);
  if(!bore)continue;
  const hub={sku,id:'h',position:[0,0,0],rotation:[0,0,0]};
  Object.assign(hub,matingPose(hub,bore,shaft,tip,{depth:.1,references:refs}));
  for(const [a,b] of [[hub,shaft],[shaft,hub]]){
   for(const hit of [nearestMate(a,[b],refs),nearestAssemblyMate([a,b],refs,[a.id])]){
    assert(hit,name);
    const actual=a===hub?hit.sourceRef:hit.targetRef;
    assert(driveBorePriority(tip,actual,sku,rows)>0,name);
    assert(hit.depth>=Math.min(bore.maxDepth??bore.depth,tip.maxDepth??tip.depth)-.01,name+' '+hit.depth);
    if(actual.profile==='square-drive')assert(keyedRollError({...a,...hit.pose},hit.sourceRef,b,hit.targetRef,refs)<.01,name);
   }
  }
  count++;
 }
 console.log(dir||'go',count,'drive parts, dragged both directions');
 assert(count>3);
}
