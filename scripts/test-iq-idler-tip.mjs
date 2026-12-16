import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
globalThis.location={href:'http://localhost/assembly/iq/editor.html'};
const {attachmentReferences,nearestMate,matingPose,keyedRollError}=await import('../public/assembly/mating.js');
const {nearestAssemblyMate}=await import('../public/assembly/assembly-mating.js');
const {compatibleReferences,insertionLimit}=await import('../public/assembly/connector-policy.js');
const refs=JSON.parse(readFileSync('public/assembly/iq/connectors.json','utf8')).parts;
const pin={id:'p',sku:'228-2500-084',position:[10,20,30],rotation:[12,25,-48]};
const ends=attachmentReferences(refs[pin.sku]);
const tip=ends.find(r=>r.profile==='square-drive'),journal=ends.find(r=>r.id==='4');
assert(journal && tip && tip.normal[1]===1);
assert(Math.abs(tip.point[1]-tip.maxDepth-.889)<.001);
for(const sku of ['228-2500-214','228-2500-227','iq-200mm-travel-wheel','228-2536']){
 const bore=refs[sku].find(r=>r.profile==='square-drive');
 assert(compatibleReferences(tip,bore,pin.sku,sku));
 assert(!compatibleReferences(journal,bore,pin.sku,sku));
 assert.equal(insertionLimit(bore,tip),tip.maxDepth);
 const hub={id:'h',sku,position:[0,0,0],rotation:[0,0,0]};
 Object.assign(hub,matingPose(hub,bore,pin,tip,{depth:.1,references:refs}));
 for(const [a,b] of [[hub,pin],[pin,hub]]){
  for(const hit of [nearestMate(a,[b],refs),nearestAssemblyMate([a,b],refs,[a.id])]){
   assert(hit,sku);
   assert.equal((a===pin?hit.sourceRef:hit.targetRef).id,tip.id,sku);
   assert.equal((a===hub?hit.sourceRef:hit.targetRef).profile,'square-drive',sku);
   assert(hit.depth>0 && hit.depth<=tip.maxDepth);
   assert(keyedRollError({...a,...hit.pose},hit.sourceRef,b,hit.targetRef,refs)<.01);
  }
 }
 console.log('PASS',sku);
}
