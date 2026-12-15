import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
globalThis.location={href:'http://localhost/assembly/iq/editor.html'};
const {nearestMate,matingPose}=await import('../public/assembly/mating.js');
const {nearestAssemblyMate}=await import('../public/assembly/assembly-mating.js');
const {pinLayers,layeredPin}=await import('../public/assembly/pin-layers.js');
const refs=JSON.parse(readFileSync('public/assembly/iq/connectors.json')).parts;
const project=process.argv[2]?JSON.parse(readFileSync(process.argv[2])):{parts:[
 {id:'plate',sku:'228-2500-040',position:[0,0,0],rotation:[0,0,0]},
 {id:'pin',sku:'228-2500-061',rotation:[180,0,180],position:[0,0,0],mate:{target:'plate',sourceRef:'8',targetRef:'46',depth:10.9}}
]};
const plate=project.parts[0];
for(const original of project.parts.filter(p=>p.sku.endsWith('061')||p.sku.endsWith('062'))){
 const others=project.parts.filter(p=>p!==original);
 const hole=refs[plate.sku].find(r=>r.id===original.mate.targetRef);
 for(const tip of refs[original.sku].filter(r=>!r.internalFace)){
  const face=tip.id===original.mate.sourceRef?hole:refs[plate.sku].find(r=>r.point[0]===hole.point[0]&&r.point[2]===hole.point[2]&&r.normal[1]===-hole.normal[1]);
  for(const depth of layeredPin(tip)?pinLayers(tip):[tip.depth]){
   const pin={...original,...matingPose(original,tip,plate,face,{depth,references:refs})};
   delete pin.mate;
   pin.position[0]+=.4;
   const excludedMates=tip.id===original.mate.sourceRef&&depth===original.mate.depth?[]:[original.mate];
   for(const hit of [nearestMate(pin,others,refs,{excludedMates}),nearestAssemblyMate([...others,pin],refs,[pin.id])]){
    assert.deepEqual([hit?.sourceRef.id,hit?.targetRef.id,hit?.depth],[tip.id,face.id,depth]);
   }
   console.log(original.sku,tip.id,face.id,depth);
  }
 }
}
