import {chromium} from '@playwright/test';
import fs from 'node:fs';
import sharp from 'sharp';
const out='public/blocky/previews';
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage();
 page.on('pageerror',e=>console.error(e.message));
 await page.route('**/preview-three/*.js',r=>r.fulfill({path:'node_modules/three/build/'+r.request().url().split('/').pop(),contentType:'text/javascript'}));
 await page.route('**/App-*.js',async r=>{
  const response=await r.fetch();
  await r.fulfill({response,body:(await response.text()).replace('K.group.refreshEye=','window.previewSource={objects:b,create:me,robot:K.group};K.group.refreshEye=')});
 });
 await page.goto(process.env.BLOCKY_URL||'http://localhost:3100/blocky/index.html',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.previewSource?.robot.cadBoxes?.length);
 page.on('console',m=>{if(m.text().startsWith('BODY'))console.log(m.text())});
 const ids=await page.evaluate(async()=>{
  const T=await import('/preview-three/three.module.js');
  const {objects,create,robot}=previewSource;
  const {l:fields}=await import('/blocky/assets/'+performance.getEntriesByType('resource').map(e=>e.name.split('/').pop()).find(n=>n.startsWith('map-policy-')));
  const all=[...fields,{id:'sandbox',objects},{id:'football-08',objects:[]}];
  console.log('BODY',JSON.stringify(robot.children.map(n=>[n.name,n.visible,n.scale.x]).slice(-5)));
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(768,512);renderer.shadowMap.enabled=true;
  const white=0xfafcff;
  const samples={};
  for(const key of new Set(['go-super-code-base-2-0','go-shuttle',...fields.map(m=>window.mxFieldBody(m))])){
   await robot.swapMindxBody(key);
   samples[key]=robot.children.find(n=>n.name===key).clone();
  }
  window.renderMap=id=>{
   const m=all.find(f=>f.id===id),scene=new T.Scene();
   scene.background=new T.Color(0xeaf1f7);
   const light=new T.DirectionalLight(0xfff9e7,2.15);light.position.set(-4,8,-5);
   light.castShadow=true;light.shadow.mapSize.set(1024,1024);scene.add(light,new T.HemisphereLight(0xffffff,0xa2b5d2,1.95));
   const soccer=id==='football-08';
   const list=m.objects.map(o=>({...o}));
   const points=[{x:0,z:0},...m.checkpoints||[],...m.goal?[m.goal]:[]];
   const bounds=new T.Box3();
   for(const p of points)bounds.expandByPoint(new T.Vector3(p.x,0,p.z));
   for(const o of list){
    for(const s of [-1,1])bounds.expandByPoint(new T.Vector3(o.x+s*o.width/2,o.height||0,o.z+s*o.depth/2));
   }
   if(soccer)bounds.set(new T.Vector3(-6,0,-8),new T.Vector3(6,1,8));
   const size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
   const unit=Math.max(size.x,size.z)/100;
   function mesh(g,color,x,y,z){
    const node=new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.82}));
    node.position.set(x,y,z);scene.add(node);return node;
   }
   const w=size.x+unit*1.5,d=size.z+unit*1.5;
   mesh(new T.BoxGeometry(w,unit*1.6,d),0x91a9bf,center.x,-unit,center.z);
   mesh(new T.BoxGeometry(w,unit*.2,d),soccer?0x33966d:white,center.x,-unit*.1,center.z);
   if(!m.practice&&!soccer){
    for(const axis of ['x','z']){
     const span=axis==='x'?w:d;
     for(let k=Math.ceil(-span/2);k<span/2;k++)mesh(new T.BoxGeometry(axis==='x'?.016:w,.002,axis==='z'?.016:d),0xc9d8e6,center.x+(axis==='x'?k:0),0,center.z+(axis==='z'?k:0));
    }
   }
   const models=list.map(o=>{
    const n=create(o,o.color==='black'&&!o.surface?{color:'#314860'}:{});
    scene.add(n);return n;
   });
   if(id.startsWith('mx-vr-'))mxVR.reset(id,list,models,scene);
   const ring=(x,z,r,color)=>mesh(new T.RingGeometry(r*.68,r,48),color,x,Math.max(.007,.05*unit),z).rotation.x=-Math.PI/2;
   if(soccer){
    for(const z of [-8,0,8])mesh(new T.BoxGeometry(12,.01,.07),white,0,0,z);
    for(const x of [-6,6])mesh(new T.BoxGeometry(.07,.01,16),white,x,0,0);
    ring(0,0,1.6,white);mesh(new T.SphereGeometry(.29),white,0,.29,0);
   }
   if(!m.practice&&m.goal){
    for(const p of m.checkpoints)ring(p.x,p.z,unit*2.4,0x5556e7);
    ring(m.goal.x,m.goal.z,unit*3.6,0xf78011);
   }
   const source=samples[window.mxFieldBody(m)];
   if(!soccer)ring(0,0,unit*4.6,0x1174f2);
   if(source&&!soccer){
    const copy=source.clone(),scale=unit*11;copy.visible=true;copy.traverse(n=>{if(n.isMesh)n.material=new T.MeshStandardMaterial({color:n.material.color.getHex()})});
    copy.scale.multiplyScalar(scale);copy.position.multiplyScalar(scale);copy.position.y+=.008;scene.add(copy);
   }
   const cam=new T.OrthographicCamera(-1,1,1,-1,.01,500);
   cam.position.copy(center).add(new T.Vector3(size.z>size.x*1.4?53:15,48,-33));
   cam.lookAt(center);cam.updateMatrixWorld();
   const box=new T.Box3();
   for(const x of [-w/2,w/2])for(const z of [-d/2,d/2])for(const y of [-2*unit,Math.min(size.y,unit*6)])box.expandByPoint(new T.Vector3(center.x+x,y,center.z+z).applyMatrix4(cam.matrixWorldInverse));
   const mid=box.getCenter(new T.Vector3()),a=box.getSize(new T.Vector3()),half=Math.max(a.x/1.5,a.y)*.538;
   cam.left=mid.x-half*1.5;cam.right=mid.x+half*1.5;cam.top=mid.y+half;cam.bottom=mid.y-half;cam.updateProjectionMatrix();
   light.position.copy(center).add(new T.Vector3(-50,90,-45).multiplyScalar(unit));
   light.target.position.copy(center);scene.add(light.target);
   Object.assign(light.shadow.camera,{left:-unit*76,right:unit*76,top:unit*76,bottom:-unit*76,near:unit,far:unit*230});
   light.shadow.camera.updateProjectionMatrix();light.shadow.bias=-.0004;
   scene.traverse(n=>{if(n.isMesh){n.receiveShadow=true;n.castShadow=n.position.y>unit*.1||n.parent!==scene}});
   renderer.render(scene,cam);
   const data=renderer.domElement.toDataURL('image/webp',.89);
   scene.traverse(n=>{if(n.isMesh&&n.material?.isMeshStandardMaterial&&n.geometry.type!=='BufferGeometry'){n.geometry.dispose();n.material.dispose()}});
   return data.split(',')[1];
  };
  return all.map(m=>m.id);
 });
 for(const id of ids){
  if(process.argv[2]&&!id.startsWith(process.argv[2]))continue;
  const img=Buffer.from(await page.evaluate(id=>window.renderMap(id),id),'base64');
  if((await sharp(img).stats()).channels[0].stdev<4)throw Error('Blank '+id);
  fs.writeFileSync(out+'/'+id+'.webp',img);
 }
 console.log('Rendered',ids.length);
}finally{await browser.close()}
