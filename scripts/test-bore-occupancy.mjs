import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
globalThis.location={href:'http://localhost/assembly/iq/editor.html'};
const {assemblyMatingContext,occupiedAssemblyReferences,previewAssemblyConnection,nearestAssemblyMate}=await import('../public/assembly/assembly-mating.js');
const {nearestMate}=await import('../public/assembly/mating.js');
const {compatibleReferences}=await import('../public/assembly/connector-policy.js');
const refs=JSON.parse(readFileSync('public/assembly/iq/connectors.json')).parts;
const make=(code,id)=>({sku:'228-2500-'+code,id,position:[100,200,300],rotation:[22,5,17]});
const shaft=make('261','s');
shaft.position=[0,0,0];
const [tip,other]=refs[shaft.sku].filter(r=>r.profile==='square-drive'&&r.kind==='pin');
const items=[shaft];
const use=(part,hole,end,depth)=>previewAssemblyConnection([...items,part],refs,{
 sourceId:part.id,targetId:shaft.id,sourceRef:hole,targetRef:end,depth,movingIds:[part.id]
}).source;
let checked=0;
for(const [sku,rows] of Object.entries(refs)){
 const hole=rows.find(r=>r.kind==='hole'&&r.id!=='motor-output'&&r.depth>1&&r.depth<20&&compatibleReferences(r,tip,sku,shaft.sku));
 if(!hole)continue;
 const mounted=use({...make('','a'),sku},hole,tip,40);
 items.push(mounted);
 const occupancy=occupiedAssemblyReferences(assemblyMatingContext(items,refs));
 const limit=occupancy.stops.get('s|'+tip.id);
 assert(limit<=40-hole.depth+.01,sku);
 assert(occupancy.has('a|'+hole.id));
 const beam=make('026','b'),bore=refs[beam.sku][0];
 assert.throws(()=>use(beam,bore,tip,55),/chắn|sử dụng/);
 if(limit>10){
  const near=use(beam,bore,tip,limit-1);
  delete near.mate;
  assert(nearestMate(near,items,refs,{occupied:occupancy})?.depth<=limit+.01,sku);
  assert(nearestAssemblyMate([...items,near],refs,['b']),sku);
 }
 assert(use(beam,bore,other,10));
 items.pop();
 checked++;
}
assert(checked>100);
console.log('PASS',checked,'IQ round and keyed bores, independent shaft ends');

// A short pin occupies both faces of one wall but leaves the far wall free.
const wall=make('1469','wall'),peg=make('060','peg');
const tipRef=refs[peg.sku].find(r=>r.kind==='pin'&&!r.internalFace);
const fit=previewAssemblyConnection([wall,peg],refs,{sourceId:peg.id,targetId:wall.id,
 sourceRef:tipRef,targetRef:'1',movingIds:[peg.id]});
const used=occupiedAssemblyReferences(assemblyMatingContext(fit.parts,refs));
assert(used.has('wall|1')&&used.has('wall|3'));
assert(!used.has('wall|4'));
const extra=make('060','extra');
assert.throws(()=>previewAssemblyConnection([...fit.parts,extra],refs,{sourceId:extra.id,targetId:wall.id,
 sourceRef:tipRef,targetRef:'3',movingIds:[extra.id]}),/sử dụng/);
console.log('PASS independent coaxial walls and both faces of a filled bore');
