import {buildSurroundings} from './environment.js';
import {spec,palette,trimCargo} from './objects.js';
import * as T from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

export function mount(host,events,fail){
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFShadowMap;
 host.append(renderer.domElement);
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(36,1,.1,120);
 scene.background=new T.Color(0xe4edf6);
 camera.position.set(4,25,17);
 const orbit=new OrbitControls(camera,renderer.domElement);
 orbit.maxPolarAngle=1.48;orbit.minDistance=3;orbit.maxDistance=52;
 let frame=0;
 const draw=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;renderer.render(scene,camera)})};
 orbit.mouseButtons.RIGHT=T.MOUSE.ROTATE;
 orbit.maxPolarAngle=1.22;
 orbit.saveState();
 const canvas=renderer.domElement;
 const ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),0);
 const cursor=new T.Mesh(new T.BoxGeometry(1,.035,1),new T.MeshBasicMaterial({color:0x00ac94,transparent:true,opacity:.46,depthTest:false}));
 cursor.visible=false;cursor.renderOrder=100;scene.add(cursor);
 let pointer=null,last=-1;
 function pick(e){
  const rect=canvas.getBoundingClientRect();
  ray.setFromCamera(new T.Vector2((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2),camera);
  if(events.current.inspect&&pointer===null){
   const picked=ray.intersectObjects(layer.children,false).find(h=>h.object.userData.cell!=null);
   if(picked){cursor.position.set(picked.object.position.x,.025,picked.object.position.z);return picked.object.userData.cell}
  }
  const hit=ray.ray.intersectPlane(plane,new T.Vector3());
  if(!hit)return -1;
  const x=Math.round(hit.x),z=Math.round(hit.z);
  if(Math.abs(x)>7||Math.abs(z)>7)return -1;
  cursor.position.set(x,.025,z);
  return (z+7)*15+x+7;
 }
 function down(e){
  if(!e.isPrimary||e.button!==0||events.current.orbit||e.shiftKey)return;
  e.stopImmediatePropagation();
  const cell=pick(e);
  if(cell<0||cell===112)return;
  canvas.setPointerCapture(e.pointerId);
  pointer=e.pointerId;last=cell;
  events.current.begin(cell);
 }
 function move(e){
  if(pointer!==null&&pointer!==e.pointerId)return;
  const cell=pick(e);
  cursor.visible=cell>=0&&cell!==112&&!events.current.orbit&&(e.buttons===0||pointer!==null);
  if(pointer!==null&&cell>=0&&last!==cell){last=cell;events.current.paint(cell)}
  draw();
 }
 function end(e){
  if(pointer===e.pointerId){pointer=null;events.current.end()}
  cursor.visible=false;draw();
 }
 canvas.addEventListener('pointerdown',down,true);
 canvas.addEventListener('pointermove',move);
 canvas.addEventListener('lostpointercapture',end);
 canvas.addEventListener('pointerleave',()=>{cursor.visible=false;draw()});

 const resize=new ResizeObserver(()=>{
  const w=host.clientWidth,h=host.clientHeight;
  if(!w||!h)return;
  renderer.setSize(w,h);camera.aspect=w/h;camera.zoom=Math.min(.93,w/h*.88);camera.updateProjectionMatrix();draw();
 });
 resize.observe(host);
 orbit.addEventListener('change',draw);
 const light=new T.DirectionalLight(0xfff8e8,2.4);
 light.position.set(-6,14,7);light.castShadow=true;
 Object.assign(light.shadow.camera,{left:-13,right:13,top:13,bottom:-13});
 light.shadow.camera.updateProjectionMatrix();
 light.shadow.mapSize.set(1024,1024);light.shadow.bias=-.0004;
 const ambient=new T.HemisphereLight(0xffffff,0xbfcde1,1.75);
 scene.add(light,ambient);
 let surroundings,previousEnv;
 let layer=scene;
 function box(x,z,w,d,h,color,y=h/2){
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color}));
  mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;layer.add(mesh);
 }
 box(0,0,16,16,.16,0xffffff,-.08);
 scene.add(new T.GridHelper(15,15,0x9db6cb,0xd1e0ec));
 for(const side of [-8,8]){
  box(side,0,.3,16.3,.35,0x465a71);box(0,side,16.3,.3,.35,0x465a71);
 }
 layer=new T.Group();scene.add(layer);
 function refresh(board,selected){
 release(layer);layer.clear();
 if(selected!=null){
  const ring=new T.Mesh(new T.RingGeometry(.59,.65,48),new T.MeshBasicMaterial({color:0x00aa86,depthTest:false,transparent:true}));
  ring.rotation.x=-Math.PI/2;ring.position.set(selected%15-7,.03,Math.floor(selected/15)-7);ring.renderOrder=99;layer.add(ring);
 }
 for(const kind of ['wall','crate','post','disc','red','blue','green','line']){
  for(const [n,i] of (board[kind]||[]).entries()){
   const cfg=spec(kind,n,board.settings?.[i]);
   const {width:w,depth:d,height:h,color,shape}=cfg;
   const obj=new T.Mesh(shape?new T.CylinderGeometry(w/2,w/2,h,36):new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color:palette[color]}));
   obj.position.set(i%15-7,h/2,Math.floor(i/15)-7);obj.castShadow=h>.01;obj.userData.cell=i;
   if(kind==='crate')trimCargo(obj,cfg,T.Mesh,T.BoxGeometry,T.CylinderGeometry,T.MeshStandardMaterial,x=>x);
   if(kind==='disc'){
    const rim=new T.Mesh(new T.TorusGeometry(w/2-.018,.012,8,40),new T.MeshStandardMaterial({color:0xdbe7f2}));
    rim.rotation.x=Math.PI/2;rim.position.y=h/2;obj.add(rim);
   }
   layer.add(obj);
  }
 }
  if(board.disc?.length)box(board.goal%15-7,Math.floor(board.goal/15)-7,2.5,2.5,.009,0x9fe8c5);

 [...board.cp,board.goal].forEach((i,n)=>{
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d');
  ctx.fillStyle=i===board.goal?'#00866c':'#ffb832';ctx.beginPath();ctx.arc(64,64,62,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=i===board.goal?'white':'#152f43';ctx.font='bold 56px Arial';ctx.textAlign='center';
  ctx.fillText(i===board.goal?'⚑':String(n+1),64,83);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  const mark=new T.Mesh(new T.PlaneGeometry(.9,.9),new T.MeshBasicMaterial({map,transparent:true}));
  mark.rotation.x=-Math.PI/2;mark.position.set(i%15-7,.015,Math.floor(i/15)-7);layer.add(mark);
 });
 draw();
 }
 let closed=false,vehicle,activeModel;
 function load(model){
 if(activeModel===model)return;
 activeModel=model;
 if(vehicle){scene.remove(vehicle);release(vehicle);vehicle=null}
 delete host.dataset.ready;
 loadAsset(model);
 }

 function release(root){
  root.traverse(n=>{
   n.geometry?.dispose();
   for(const mat of [n.material].flat()) {mat?.map?.dispose();mat?.dispose()}
  });
 }
 function loadAsset(model){
 new GLTFLoader().load('/robot-models/'+model+'.glb',({scene:body})=>{
  if(closed||activeModel!==model){release(body);return}
  const left=body.getObjectByName('part-wheel-L')||body.getObjectByName('part-wheel-drive0');
  const right=body.getObjectByName('part-wheel-R')||body.getObjectByName('part-wheel-drive1');
  if(!left||!right){release(body);fail();return}
  const axle=left.position.clone().sub(right.position);
  if(axle.x<0)axle.negate();
  body.rotation.y=Math.atan2(axle.z,axle.x);
  body.updateMatrixWorld(true);
  const centers=[left,right].map(w=>new T.Box3().setFromObject(w,true).getCenter(new T.Vector3()));
  const mid=centers[0].clone().lerp(centers[1],.5);
  const envelope=new T.Box3().setFromObject(body,true);
  const scale=Math.min(4.5,.47/Math.abs(centers[0].x-mid.x),.92/Math.max(envelope.max.z-mid.z,mid.z-envelope.min.z));
  body.scale.setScalar(scale);
  const bounds=new T.Box3().setFromObject(body,true);
  body.position.set(-mid.x*scale,-bounds.min.y,-mid.z*scale);
  host.dataset.robot=model;
  body.traverse(n=>{if(n.isMesh)n.castShadow=true});
  vehicle=body;scene.add(body);host.dataset.ready='true';draw();
 },undefined,()=>{if(!closed&&activeModel===model)fail()});
 }
 return {
 update(board,model,selected){
  const signature=JSON.stringify(board.environment??{});
  if(signature!==previousEnv){
   if(surroundings){scene.remove(surroundings);release(surroundings)}
   surroundings=buildSurroundings(T,scene,light,ambient,board.environment);
   previousEnv=signature;
   host.dataset.environment=board.environment?.theme??'studio';
  }
  refresh(board,selected);load(model);
 },
 reset(){orbit.reset();draw()},
 dispose(){closed=true;cancelAnimationFrame(frame);resize.disconnect();orbit.dispose();release(scene);light.shadow.dispose();renderer.dispose();renderer.domElement.remove();delete host.dataset.ready}};
}