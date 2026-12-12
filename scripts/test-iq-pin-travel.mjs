import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
globalThis.location={href:'http://localhost/assembly/iq/editor.html'};
const {compatibleReferences,insertionLimit,recommendedInsertionDepth}=await import('../public/assembly/connector-policy.js');
const {matingPose,worldReference}=await import('../public/assembly/mating.js');
const refs=JSON.parse(readFileSync('public/assembly/iq/connectors.json')).parts;
const beam={sku:'228-2500-028',position:[12,25,6],rotation:[20,45,30]};
const holes=refs[beam.sku].filter(r=>r.kind==='hole'&&r.radius>=2&&r.radius<=2.3);
assert.ok(holes.length);
let checked=0;
for(const [sku,ends] of Object.entries(refs)){
 if(!ends.some(r=>r.internalFace))continue;
 for(const end of ends){
  for(const hole of holes){
   const fits=compatibleReferences(end,hole,sku,beam.sku);
   assert.equal(fits,!end.internalFace,sku+' '+end.id);
   assert.equal(fits,compatibleReferences(hole,end,beam.sku,sku));
   checked++;
  }
 }
}
for(const [code,depths] of Object.entries({'060':[4.55,4.55],'061':[4.55,10.9],'062':[10.9,10.9],'086':[10.9],'087':[17.25],'089':[17.25,17.25],'090':[10.9]})){
 const sku='228-2500-'+code;
 const tips=refs[sku].filter(r=>!r.internalFace);
 assert.deepEqual(tips.map(t=>insertionLimit(t,holes[0])),depths);
 for(const tip of tips){
  const collar=refs[sku].find(r=>r.radius>3&&r.normal[1]===tip.normal[1]);
  for(const hole of holes){
   const depth=recommendedInsertionDepth(tip,hole,sku,beam.sku);
   const pose=matingPose({...beam,sku},tip,beam,hole,{depth,twist:75,references:refs});
   assert.ok(worldReference(pose,collar).point.distanceTo(worldReference(beam,hole).point)<.001,sku);
  }
 }
}
console.log('PASS IQ beam pairs',checked);
