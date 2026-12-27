// Read the lesson snapshot only from the same-origin Slide Studio wrapper.
try{
 if(new URLSearchParams(location.search).has('slideScope')&&parent!==window)
  window.mxSlideData=parent.frameElement?.dataset;
}catch{}
const iq=window.mxSlideData?.assembly?JSON.parse(window.mxSlideData.assembly):null
// Match native RoboCode module IDs to the actual IQ parts before Blockly loads.
const iqPorts=iq?.parts?[
 ['distance-front',iq.parts.find(p=>p.sku==='228-7106')],
 ['eye-front',iq.parts.find(p=>p.sku==='228-7082')],
 ...iq.parts.filter(p=>['228-3010','228-2677'].includes(p.sku)).slice(0,2).map((p,i)=>[i?'bumper-right':'bumper-left',p])
].filter(([,p])=>p):[]
if(iq)window.mxIQModules=(id,modules)=>{
 if(id!==new URLSearchParams(location.search).get('challenge'))return modules
 return modules.flatMap(m=>{
  const part=iqPorts.find(([key])=>key===m.id)?.[1]
  if(!part)return []
  return [{...m,name:part.label,...(m.kind==='bumper'?{led:part.sku==='228-3010'}:{})}]
 })
}
window.mxLoadIQ=async()=>{
 const [T,{loadPack},{MeshoptSimplifier:lod},parts]=await Promise.all([
  import('/assembly/vendor/three.module.js'),import('/slides/cad-pack.js'),import('./meshopt_simplifier.module.js'),
  iq?iq.parts:fetch('/slides/models/semib02.json').then(r=>r.json())]);
 const [pack]=await Promise.all([loadPack('/slides/cad/m-semib02.cadp'),lod.ready]);
 if(!Array.isArray(parts)||parts.length>250)throw Error("Invalid assembly")
 const missing=[...new Set(parts.map(p=>p.sku))].filter(id=>!pack.has(id))
 if(missing.length){
  const [{GLTFLoader},{applyIQAppearance},catalog]=await Promise.all([import('/assembly/vendor/addons/loaders/GLTFLoader.js'),import('/assembly/iq/color-profile.js'),fetch('/assembly/iq/parts.json').then(r=>r.json())])
  const loader=new GLTFLoader()
  for(const id of missing){
   const part=catalog.find(c=>c.id===id)
   if(!part||!/^[-a-z0-9]+$/i.test(id))throw Error('Unknown IQ part')
   const obj=(await loader.loadAsync('/assembly/iq/parts/'+id+'/model.glb')).scene
   applyIQAppearance(obj,{...part,sku:id});obj.updateMatrixWorld(true)
   const meshes=[]
   obj.traverse(n=>{
    if(!n.isMesh)return
    const geometry=n.geometry.clone().applyMatrix4(n.matrixWorld)
    if(!geometry.index)geometry.setIndex(Array.from({length:geometry.attributes.position.count},(_,i)=>i))
    meshes.push({geometry,material:n.material})
   })
   pack.set(id,meshes)
  }
 }
 const body=new T.Group(),groups=new Map();
 let wheels=0;
 body.userData.iqMounts={}
 for(const [port,p] of iqPorts){
  const rotation=new T.Euler(...p.rotation.map(n=>n*Math.PI/180))
  const offset=p.sku==='228-3010'?[-12.55,12.55,-25.45]:p.sku==='228-2677'?[0,0,-23.88]:[0,0,-25.2]
  const origin=new T.Vector3(...offset).applyEuler(rotation).add(new T.Vector3(...p.position)).multiplyScalar(.001)
  body.userData.iqMounts[port]=[origin.toArray(),new T.Vector3(0,0,-1).applyEuler(rotation).toArray()]
 }
 for(const p of parts){
  const wheel=iq?.hardware?iq.hardware.drives.some(d=>d.wheel===p.id):p.sku==='iq-200mm-travel-wheel';
  const node=new T.Group();
  node.position.fromArray(p.position).multiplyScalar(.001);
  node.rotation.set(...p.rotation.map(a=>a*Math.PI/180));
  node.updateMatrix();
  if(wheel){node.name='part-wheel-drive'+wheels++;body.add(node)}
  for(const {geometry:g,material} of pack.get(p.sku)){
   if(!g.userData.reduced){
    g.userData.reduced=true;
    if(g.index.count>600){
     const [indices]=lod.simplifySloppy(new Uint32Array(g.index.array),g.attributes.position.array,3,null,Math.max(270,Math.floor(g.index.count/45)*3),.02);
     if(indices.length>90)g.setIndex(Array.from(indices));
    }
   }
   if(wheel){node.add(new T.Mesh(g,material));continue}
   if(!groups.has(g))groups.set(g,{material,matrices:[]});
   groups.get(g).matrices.push(node.matrix);
  }
 }
 for(const [geometry,{material,matrices}] of groups){
  const merged=new T.BufferGeometry(),v=new T.Vector3();
  const points=new Float32Array(geometry.index.count*matrices.length*3);
  let offset=0;
  for(const matrix of matrices)for(const i of geometry.index.array){
    v.fromBufferAttribute(geometry.attributes.position,i).applyMatrix4(matrix).toArray(points,offset);offset+=3;
  }
  merged.setAttribute('position',new T.BufferAttribute(points,3));
  merged.computeVertexNormals();body.add(new T.Mesh(merged,material));

 }
 return body;
};
// Slides show the 3D field only; this hook just reports the running robot.
if(window.mxSlideData?.board)window.mxSlideDraw=(map,pose,objects,group)=>{
 if(map&&map.id===window.mxSlideField?.id)window.mxSlidePose={...pose,model:group.userData.slideBody};
};
