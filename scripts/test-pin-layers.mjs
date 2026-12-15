import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
globalThis.location={href:'http://localhost/assembly/iq/editor.html'};
const {previewAssemblyConnection,nearestAssemblyMate,occupiedAssemblyReferences,assemblyMatingContext}=await import('../public/assembly/assembly-mating.js');
const {nearestMate}=await import('../public/assembly/mating.js');
for(const folder of ['iq/','']){
 const refs=JSON.parse(readFileSync('public/assembly/'+folder+'connectors.json')).parts;
 for(const code of folder?['061','062','086','087','089','090','2261','063','064']:['2261']){
  const pin={id:'pin',sku:'228-2500-'+code,position:[0,0,0],rotation:[13,20,31]};
  const tip=refs[pin.sku].filter(r=>r.kind==='pin'&&!r.internalFace).sort((a,b)=>(b.maxDepth??b.depth)-(a.maxDepth??a.depth))[0];
  const parts=[pin],key=pin.id+'|'+tip.id;
  const beam={sku:'228-2500-026',position:[400,100,200],rotation:[0,0,0]};
  const hole=refs[beam.sku].find(r=>r.kind==='hole');
  const occupied=()=>occupiedAssemblyReferences(assemblyMatingContext(parts,refs));
  let counter=0; function add(depth){
   const b={...beam,id:'b'+(++counter)};
   return previewAssemblyConnection([...parts,b],refs,{sourceId:b.id,targetId:pin.id,sourceRef:hole,targetRef:tip,movingIds:[b.id],depth});
  }
  console.log(folder,code,tip.depth,tip.maxDepth);
  for(const depth of !tip.maxDepth?[tip.depth]:code==='2261'?[11.08177,4.73177]:['087','089'].includes(code)?[17.25,10.9,4.55]:[10.9,4.55]){
   assert(!occupied().has(key));
   const result=add();
   assert(Math.abs(result.depth-depth)<.01,String(result.depth));
   const near={...beam,id:result.source.id,...result.pose};
   assert.equal(nearestMate(near,parts,refs)?.depth,result.depth);
   assert.equal(nearestAssemblyMate([...parts,near],refs,[near.id])?.depth,result.depth);
   parts.push(result.source);
  }
  assert(occupied().has(key));
  const other=refs[pin.sku].find(r=>r.kind==='pin'&&!r.internalFace&&r!==tip&&code!=='2261');
  if(other){
   assert(!occupied().has(pin.id+'|'+other.id));
   const second=previewAssemblyConnection([...parts,{...beam,id:'other'}],refs,{sourceId:'other',targetId:pin.id,sourceRef:hole,targetRef:other,movingIds:['other']});
   assert.equal(second.depth,other.maxDepth??other.depth);
  }
  if(tip.maxDepth){
   assert.throws(()=>add(),/chốt/);
   parts.splice(1,parts.length-2);
   assert.throws(()=>add(),/chốt/);
   parts.pop();
   assert.equal(add().depth,tip.maxDepth);
  }
 }
}

// Test exposed tips against each SKU with a compatible standard through bore.
// Strip the saved mate to exercise geometry-only detection.
const {compatibleReferences}=await import('../public/assembly/connector-policy.js');
for(const folder of ['iq/','']){
 const refs=JSON.parse(readFileSync('public/assembly/'+folder+'connectors.json')).parts;
 const pin={id:'pin',sku:'228-2500-'+(folder?'061':'2261'),position:[0,0,0],rotation:[17,36,-18]};
 const tip=refs[pin.sku].find(r=>r.maxDepth>10);
 let count=0;
 for(const [sku,rows] of Object.entries(refs)){
  const hole=rows.find(r=>r.kind==='hole'&&Math.abs(r.depth-4.572)<.01&&compatibleReferences(r,tip,sku,pin.sku));
  if(!hole)continue;
  const part={id:'part',sku,position:[100,200,300],rotation:[0,0,0]};
  const result=previewAssemblyConnection([pin,part],refs,{sourceId:part.id,targetId:pin.id,sourceRef:hole,targetRef:tip,movingIds:[part.id]});
  delete result.source.mate;
  const context=assemblyMatingContext([pin,result.source],refs);
  const used=occupiedAssemblyReferences(context);
  assert(used.has('part|'+hole.id),sku);
  assert(used.layers.has('pin|'+tip.id),sku);
  // Double-wall parts consume both seats.
  const outer=context.contacts.some(c=>c.target===pin.id&&c.targetRef===tip.id&&c.depth<6);
  assert.equal(used.has('pin|'+tip.id),outer,sku);
  count++;
 }
 assert(count>0);
 console.log(folder||'go',count,'standard bore SKUs');
}
