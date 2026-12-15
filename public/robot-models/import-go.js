// Read a local Assembly file. Fetch only catalog geometry from this origin.
window.mxImportGo=async function(parts,{Loader,Box,Vector}){
 const {isElectronicsCable}=await import('/assembly/electronics-housing.js');
 const {MeshoptSimplifier:lod}=await import('./meshopt_simplifier.module.js');
 await lod.ready;
 const refs=(await (await fetch('/assembly/connectors.json')).json()).parts;
 const models=new Map(),loader=new Loader();
 for(const sku of new Set(parts.map(p=>p.sku))){
  if(!/^(228|269)-[0-9-]+$/.test(sku)||!refs[sku])throw Error('SKU không hợp lệ');
  const {scene}=await loader.loadAsync('/assembly/parts/'+sku+'/model.glb');
  scene.updateMatrixWorld(true);
  const skip=[];
  scene.traverse(m=>{if(m.isMesh&&isElectronicsCable({Box3:Box,Vector3:Vector},sku,refs,new Box().setFromObject(m)))skip.push(m)});
  skip.forEach(m=>m.removeFromParent());
  const visited=new Set();
  scene.traverse(m=>{
   if(!m.isMesh||visited.has(m.geometry))return;
   const g=m.geometry,attr=g.attributes.position;
   visited.add(g);
   if(!g.index||attr.count<500)return;
   const positions=new Float32Array(attr.count*3);
   for(let i=0;i<attr.count;i++)new Vector().fromBufferAttribute(attr,i).toArray(positions,i*3);
   const [indices]=lod.simplifySloppy(new Uint32Array(g.index.array),positions,3,null,Math.max(300,Math.floor(g.index.count/30)*3),.02);
   if(indices.length>=90)g.setIndex(Array.from(indices));
  });
  models.set(sku,scene);
 }
 const body=models.values().next().value.clone(false),eyes=[];
 let pole,wheels=0;
 for(const {sku,position,rotation} of parts){
  const node=models.get(sku).clone();
  node.position.fromArray(position).multiplyScalar(.001);
  node.rotation.set(...rotation.map(a=>a*Math.PI/180),'XYZ');
  node.updateMatrix();
  const point=z=>new Vector(0,0,z).applyMatrix4(node.matrix).toArray();
  if(sku==='269-6695-000')eyes.push([point(-.01875),new Vector(0,0,-1).transformDirection(node.matrix).toArray()]);
  if(sku==='269-6702-000')pole=point(-.032);
  if(sku==='228-2500-1383')node.name='part-wheel-drive'+wheels++;
  if(sku==='228-2500-1384')node.name='part-wheel-front';
  body.add(node);
 }
 return {body,eyes,pole};
};
