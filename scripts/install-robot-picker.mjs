import fs from 'node:fs';
const base='public/blocky/';
const file=base+'assets/'+fs.readdirSync(base+'assets').find(f=>/^RobotModel-.*\.js$/.test(f));
let bundle=fs.readFileSync(file,'utf8');
const hook='function or(e,t,n){';
if (!bundle.includes('window.mindxRobotPicker')) {
  if (!bundle.includes(hook+'if(typeof document') || !bundle.includes('new sn().loadAsync')) throw Error('Review RoboCode model adapter after bundle update');
  bundle=bundle.replace(hook,hook+'if(typeof window!=="undefined"&&window.mindxRobotPicker)return window.mindxRobotPicker(e,t,n,sn,N,ze,B);');
}
// Keep the entire legacy visual subtree together, including devices added
// after chassis construction. Updates may toggle child visibility each frame.
const early='r.id!==`single-motor`&&or(a,o,[...a.children]);';
const ready='let l=nn(o,a,e);';
const wrap='{const legacy=a;a=new legacy.constructor();a.name=`Robot`;legacy.name=`RoverVisuals`;a.singleTemplate=r.id===`single-motor`;a.add(legacy);or(a,o,[legacy])}';
if(!bundle.includes(wrap)){
  if(!bundle.includes(','+early)||!bundle.includes(ready))throw Error('Review RoboCode visual hierarchy');
  bundle=bundle.replace(','+early,';').replace(ready,ready+wrap);
}
fs.writeFileSync(file,bundle);
const html=fs.readFileSync(base+'index.html','utf8');
if(!html.includes('/robot-models/picker.js')) fs.writeFileSync(base+'index.html',html.replace('</head>','  <script src="/robot-models/picker.js"></script>\n  </head>'));

// Match the live vehicle in free play. Keep original physics for Rover.
const appFile=base+'assets/'+fs.readdirSync(base+'assets').find(f=>/^App-.*\.js$/.test(f));
let app=fs.readFileSync(appFile,'utf8');
if(!app.includes('K.group.rollCadWheels')){
  const spin='for(let e of K.wheels)e.rotation.x-=(e.position.x<0?re:ie)*o/st;';
  const start=app.lastIndexOf('for(let e of t){',app.indexOf('this.robotColliders.push'));
  const end=app.indexOf('}updateRobotBoxes(e){',start);
  const loop=app.slice(start,end);
  if(start<0||end<0||loop.length>900||!loop.includes('this.robotColliders.push')||
     ![spin,'e.configure(b,x(S))','or?.updateRobotBoxes(x(S,R.angles))'].every(key=>app.includes(key))){
    throw Error('Review RoboCode motion adapter after bundle update');
  }
  app=app.slice(0,start)+'this.replaceRobotBoxes(t)}replaceRobotBoxes(t){for(const old of this.robotColliders)this.world.removeCollider(old,true);this.robotColliders.length=0;'+loop+app.slice(end);
  app=app.replace(spin,'if(K.group.rollCadWheels)K.group.rollCadWheels(m);else '+spin)
    .replace('e.configure(b,x(S))','e.configure(b,K.group.cadBoxes||x(S)),e.cadBoxes=K.group.cadBoxes')
    .replace('or?.updateRobotBoxes(x(S,R.angles))','or&&(or.cadBoxes!==K.group.cadBoxes?(or.replaceRobotBoxes(K.group.cadBoxes||x(S,R.angles)),or.cadBoxes=K.group.cadBoxes):!or.cadBoxes&&or.updateRobotBoxes(x(S,R.angles)))');
  fs.writeFileSync(appFile,app);
}

// Rapier integrates velocity at the centre of mass. The drive command is
// measured at the axle, so include the mass centre's arc around that axle.
if(!app.includes('this.robot.localCom()')){
  const turn='this.robot.setAngvel({x:0,y:p,z:0},!0)';
  if(!app.includes(turn))throw Error('Review RoboCode turn integration');
  app=app.replace(turn,turn+';if(this.cadBoxes&&p){const com=this.robot.localCom(),v=this.robot.linvel(),start=this.heading,end=start+p*e,dc=Math.cos(end)-Math.cos(start),ds=Math.sin(end)-Math.sin(start);this.robot.setLinvel({x:v.x+(dc*com.x+ds*com.z)/e,y:0,z:v.z+(dc*com.z-ds*com.x)/e},true)}');
  fs.writeFileSync(appFile,app);
}

if(!app.includes('q.singleDriveActive=')){
  const init='let q=new Rr;',turn='get supportsTurning(){return qe(this.definition).turn}';
  if(!app.includes(init)||!app.includes(turn))throw Error('Review single motor integration');
  app=app.replace(init,init+'if(K.group.metricField)q.metricGroup=K.group;q.singleDriveActive=()=>K.group.singleDrive;')
    .replace(turn,'get supportsTurning(){return !this.singleDriveActive?.()&&qe(this.definition).turn}');
  fs.writeFileSync(appFile,app);
}

// Baked GLBs may be reoriented independently of the assembly project.
// Measure each optical face in the coordinate frame the simulator loads.
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3,Box3} from 'three';
const eyes = {};
for(const file of fs.readdirSync('public/robot-models').filter(f=>f.endsWith('.glb'))){
  const id=file.slice(0,-4);if(id==='mindx-vr')continue;
  const path=id==='vex-go-super-code-base'?'scripts/robot-models/super-code-base.project.json':'public/library/reference/'+id+'.json';
  const count=JSON.parse(fs.readFileSync(path)).parts.filter(p=>p.sku==='269-6695-000').length;
  const bytes=fs.readFileSync('public/robot-models/'+file);
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  scene.updateMatrixWorld(true);
  const faces=[];
  scene.traverse(node=>{
    if(!node.isMesh||node.material.color.getHexString()!=='cbd2ef')return;
    const {index,attributes:{position}}=node.geometry;
    for(let i=0;i<(index?.count??position.count);i+=3){
      const points=[0,1,2].map(j=>new Vector3().fromBufferAttribute(position,index?index.getX(i+j):i+j).applyMatrix4(node.matrixWorld));
      const [a,b,c]=points;
      // Each window fits inside a 23 mm diameter, even on dual-eye robots.
      let face=faces.find(f=>f.seed.distanceTo(a)<.024);
      if(!face){face={seed:a,box:new Box3(),normal:new Vector3()};faces.push(face)}
      points.forEach(v=>face.box.expandByPoint(v));
      face.normal.add(b.sub(a).cross(c.sub(a)));
    }
  });
  if(faces.length!==count)throw Error('Check optical windows on '+id);
  const round=v=>v.toArray().map(x=>+x.toFixed(7));
  eyes[id]=faces.sort((a,b)=>a.box.min.z-b.box.min.z).map(({box,normal})=>{
    if(normal.length()<.00001)throw Error('Invalid lens normal on '+id);
    return [round(box.getCenter(new Vector3())),round(normal.normalize())];
  });
}
const picker='public/robot-models/picker.js';
const src=fs.readFileSync(picker,'utf8');
fs.writeFileSync(picker,src.replace(/const eyeFrames = .*;/,'const eyeFrames = '+JSON.stringify(eyes)+';'));
const policyFile=base+'assets/'+fs.readdirSync(base+'assets').find(f=>/^map-policy-.*\.js$/.test(f));
let policy=fs.readFileSync(policyFile,'utf8');
if(!policy.includes('cadOptics')){
  if(!policy.includes('function lt(e,t,n,r,i,a){let o={},s=et(r,a);for(let n of r.modules)')||!policy.includes('for(let e of s){if(e.id===n.id)'))throw Error('Review Eye ray integration');
  policy=policy.replace('function lt(e,t,n,r,i,a){let o={},s=et(r,a);for(let n of r.modules){',
    'function lt(e,t,n,r,i,a,cadOptics){let o={},s=et(r,a),eyeIndex=0;for(let n of r.modules){let optical=cadOptics&&n.kind==="eye";if(optical){let lens=cadOptics[eyeIndex++];if(!lens){o[n.id]={kind:"eye",rangeMm:0,distanceMm:null,detected:false,color:null,pressed:false,blockedByRobot:false,brightnessPercent:0};continue}n={...n,...lens,rangeMm:lens.scale*(n.rangeMm===18?18:40)}}')
    .replace('for(let e of s){if(e.id===n.id)','for(let e of s){if(optical)break;if(e.id===n.id)')
    .replace('n.kind===`eye`&&(r.brightnessPercent=', 'if(optical){r.rangeMm/=n.scale;if(r.distanceMm!=null)r.distanceMm/=n.scale}n.kind===`eye`&&(r.brightnessPercent=');
  fs.writeFileSync(policyFile,policy);
}
if(!app.includes('K.group.cadOptics')){
  if(app.split(',S,et,R.angles)').length!==5||!app.includes('o.material.opacity=e.enabled?.95:.4'))throw Error('Review sensor calls');
  app=app.replaceAll(',S,et,R.angles)',',S,et,R.angles,K.group.cadOptics)')
    .replace('o.material.opacity=e.enabled?.95:.4','o.visible=s.visible=e.enabled,o.material.opacity=e.enabled?.95:.4')
    .replace('let In=()=>{for(let e of Nn)', 'let In=()=>{K.group.showEyeHits?.(cn.readings,S.modules,Dt,Pt,Rt);for(let e of Nn)');
  fs.writeFileSync(appFile,app);
}

if(!policy.includes('...lt(e,t,n,r,i,a,arguments[6])')){
  if(!policy.includes('...lt(e,t,n,r,i,a)'))throw Error('Review sensor dispatcher');
  policy=policy.replace('...lt(e,t,n,r,i,a)','...lt(e,t,n,r,i,a,arguments[6])');
  fs.writeFileSync(policyFile,policy);
}

if(!app.includes('K.group.refreshEye=')){
 app=app.replace('let In=()=>{K.group.showEyeHits','K.group.refreshEye=()=>{cn=$t(q.getPose(),pt(),++Xt,S,et,R.angles,K.group.cadOptics);In()};let In=()=>{K.group.showEyeHits');
 fs.writeFileSync(appFile,app);
}

if(!app.includes('function renderCadEye(')){
 app=app.replace('function ur(e,t){','function renderCadEye(group,readings,modules){group.showEyeHits?.(readings,modules,Dt,Pt,Rt)}function ur(e,t){')
   .replace('K.group.showEyeHits?.(cn.readings,S.modules,Dt,Pt,Rt)','renderCadEye(K.group,cn.readings,S.modules)');
 fs.writeFileSync(appFile,app);
}

if(!app.includes('window.bindGoMagnet')){
 const edits=[
  ['K.group.refreshEye=()=>{cn=', 'K.group.refreshEye=()=>{window.bindGoMagnet(K.group,R.allMagnets,Ke.height);cn='],
  ['function cr(e,t,n,r){if(n.material','function cr(e,t,n,r){if(t.cadMissing||n.material'],
  ['let t=i(e.catchRadiusMeters,.014),n=i(e.catchRadiusMeters,e.catchRadiusMeters)','let t=i(1,.06),n=i(1,1)'],
  ['o.visible=s.visible=e.enabled','o.scale.setScalar(e.catchRadiusMeters),s.scale.setScalar(e.catchRadiusMeters),o.visible=s.visible=e.enabled&&!e.cadMissing&&!e.heldEntityId'],
  ['kind:`moved`,entityId:e.id,x:t,z:s','kind:`moved`,entityId:e.id,x:t,z:s,poleY:o.pole?.y'],
  ['holdObject(e,t,n){let r=this.movable','holdObject(e,t,n,poleY){let r=this.movable'],
  ['let i=r.body.translation();r.body.bodyType()', 'let i=r.body.translation();if(poleY!=null)i.y=Math.max(r.height/2,poleY-r.height/2);r.body.bodyType()'],
  ['or?.holdObject(e.entityId,e.x,e.z);let t=b.findIndex','or?.holdObject(e.entityId,e.x,e.z,e.poleY);let t=b.findIndex'],
  ['for(let e of or?.positions()??[])','window.stepGoDiscs(b,ut,R.allMagnets,cr,or);for(let e of or?.positions()??[])'],
  ['Object.assign(e,n);let r=ut[t]','Object.assign(e,n);if(e.shape==="disc"&&e.pushable){e.y=n.y??0;e.fallSpeed=0}let r=ut[t]']
 ];
 for(const [from,to] of edits){if(!app.includes(from))throw Error('Review magnet hook '+from);app=app.replace(from,to)}
 fs.writeFileSync(appFile,app);
}
policy=policy.replaceAll('width:.56,depth:.56,height:.06,shape:`disc`,color:', 'width:.56,depth:.56,height:.032,shape:`disc`,color:');
fs.writeFileSync(policyFile,policy);

if(!app.includes('function bindCadPole(')){
 app=app.replace('function renderCadEye(', 'function bindCadPole(group,magnets){window.bindGoMagnet(group,magnets,Ke.height)}function renderCadEye(')
   .replace('window.bindGoMagnet(K.group,R.allMagnets,Ke.height)','bindCadPole(K.group,R.allMagnets)');
 fs.writeFileSync(appFile,app);
}

// Attach in robot-local coordinates so the disc slides under the pole
// without jumping to its centre on the first physics tick.
if(!app.includes('o.pickOffset')){
 const start='this.held.set(o.id,e.id),a.add(e.id)';
 const move='this.held.set(o.id,e.id),e.x=t,e.z=s,';
 if(!app.includes(start)||!app.includes(move))throw Error('Review magnet movement');
 app=app.replace('update(e,t,n){let r=[],i=new Map(n.map(e=>[e.id,e]))','update(e,t,n,dt){let r=[],i=new Map(n.map(e=>[e.id,e])),heading=e.heading')
 .replace('je.update(q.getPose(),R.allMagnets,b)','je.update(q.getPose(),R.allMagnets,b,cr)')
 .replace(start,'o.pickOffset=o.pole?{x:e.x-t,z:e.z-s,yaw:heading,time:0}:null,'+start)
 .replace(move,'if(o.pickOffset){const d=o.pickOffset,angle=heading-d.yaw,k=Math.max(0,1-(d.time+=dt)/.16)**2;t+=k*(d.x*Math.cos(angle)+d.z*Math.sin(angle));s+=k*(d.z*Math.cos(angle)-d.x*Math.sin(angle))}'+move)
 .replace('kind:`attached`,entityId:e.id,x:t,z:s','kind:`attached`,entityId:e.id,x:o.pole?e.x:t,z:o.pole?e.z:s');
 fs.writeFileSync(appFile,app);
}

const page=fs.readFileSync(base+'index.html','utf8');
if(!page.includes('disc-fields.js'))fs.writeFileSync(base+'index.html',page.replace('<script src="/robot-models/picker.js">','<script src="/robot-models/disc-fields.js"></script><script src="/robot-models/picker.js">'));
if(!policy.includes('mxDiscFields')){
 policy=policy.replace('sr.push(...ar());','sr.push(...window.mxDiscFields.maps.map(m=>({...m,rules:X})));sr.push(...ar());')
 .replace('yn={[M.mapId]:dn','yn={...window.mxDiscFields.steps,[M.mapId]:dn')
 .replace('"metal-retrieval":{template:', '...window.mxDiscFields.templates,"metal-retrieval":{template:');
 fs.writeFileSync(policyFile,policy);
}
if(!app.includes('mxDiscFields')){
 app=app.replace('let K=lt(S,Re.current);','let K=lt(S,Re.current);if(w?.id?.startsWith("mx-disc-")){K.group.metricField=true;K.group.swapMindxBody(w.model)}')
 .replace('constrainPose(e){let t=this.definition?', 'constrainPose(e){if(this.metricGroup)return window.mxDiscFields.motion(this.metricGroup,this.pose,e,this.objects);let t=this.definition?')
 .replace('points:U,topViewFromNegativeZ:', 'points:U,metric:w?.id?.startsWith("mx-disc-"),topViewFromNegativeZ:')
 .replace('...n.points.map(e=>e.x))-.8','...n.points.map(e=>e.x))-(n.metric?.05:.8)')
 .replace('...n.points.map(e=>e.x))+1.8','...n.points.map(e=>e.x))+(n.metric?.05:1.8)')
 .replace('...n.points.map(e=>e.z))-1,','...n.points.map(e=>e.z))-(n.metric?.05:1),')
 .replace('...n.points.map(e=>e.z))+1,','...n.points.map(e=>e.z))+(n.metric?.05:1),');
 fs.writeFileSync(appFile,app);
}

if(!app.includes('const vexMagnetReady=')){
 app=app.replace('let r=Ee(e.type,t,{motorId:', 'const vexMagnetReady=e.type==="vex_energize_magnet"&&rt(t).length>0;let r=vexMagnetReady?null:Ee(e.type,t,{motorId:')
 .replace('Math.min(...t))*2/Math.min(1,this.camera.aspect)','Math.min(...t))*(this.layout.metric?1.38:2)/Math.min(1,this.camera.aspect)')
 .replace('this.layout=e,this.overview()', 'this.layout=e,this.controls.minDistance=e.metric?.35:2,this.overview()');
 fs.writeFileSync(appFile,app);
}

// The CAD picker must update the sandbox device list used by Blockly.
function syncPole(robot, mounts){
 const magnets=robot.electromagnets||[],auto="cad-electromagnet";
 if(!window.mxCadMagnet?.())return magnets.some(m=>m.id===auto)?{...robot,revision:robot.revision+1,electromagnets:magnets.filter(m=>m.id!==auto)}:robot;
 if(magnets.length)return robot;
 const mount=mounts(robot).find(m=>m.id==="underbody-front");
 if(!mount)return robot;
 const used=new Set([...robot.modules,...robot.motors||[],...robot.screens||[]].map(d=>d.port));
 const port=[7,8,6,5,4,3,2,1].find(p=>!used.has(p));
 if(!port)return robot;
 return {...robot,revision:robot.revision+1,electromagnets:[{id:auto,name:"Nam châm điện",port,mount:{x:mount.x,y:mount.y,z:mount.z,yaw:mount.yaw,pitch:mount.pitch,roll:0},config:{}}]};
}
if(!policy.includes('window.mxSyncPole=')){
 policy+='\nwindow.mxSyncPole=robot=>('+syncPole.toString()+')(robot,de);\n';
 fs.writeFileSync(policyFile,policy);
}
if(!app.includes('mx-body-change')){
 const anchor='(0,Z.useEffect)(()=>{D&&Mt.selectM';
 if(!app.includes(anchor))throw Error('Review CAD model synchronization');
 app=app.replace(anchor,'(0,Z.useEffect)(()=>{if(K!=="sandbox"||B==="running")return;const sync=()=>{const next=window.mxSyncPole(U);if(next!==U&&F.current){Ai(F.current,next);Xe(next)}};queueMicrotask(sync);window.addEventListener("mx-body-change",sync);return()=>window.removeEventListener("mx-body-change",sync)},[K,U,B]);'+anchor);
 fs.writeFileSync(appFile,app);
}
const blocksFile=base+'assets/'+fs.readdirSync(base+'assets').find(f=>/^robotBlocks-.*\.js$/.test(f));
const blocks=fs.readFileSync(blocksFile,'utf8');
fs.writeFileSync(blocksFile,blocks.replace('!n||e.id===n.magnetId','!n?.magnetId||e.id===n.magnetId'));
if(!app.includes('VR Playground')){
 const patches=[
 ['{id:`practice`,name:`Thực hành`','{id:"vr",name:"VR Playground",subtitle:"Robot 3D · Lập trình",icon:"robot"},{id:`practice`,name:`Thực hành`'],
 ['if(b===`training`!==e.training)','if(b==="vr"&&!window.mxVR.has(e.id)||b==="practice"&&e.id.startsWith("mx-vr-"))return false;if(b===`training`!==e.training)'],
 ['ue=e=>le.filter(t=>e===`training`','ue=e=>le.filter(t=>e==="vr"?window.mxVR.has(t.id):!(e==="practice"&&t.id.startsWith("mx-vr-"))&&e===`training`'],
 ['if(w?.id?.startsWith("mx-disc-"))','if(window.mxVR.has(w?.id))'],
 ['f(`world`);let ft=', 'if(w?.id?.startsWith("mx-vr-"))window.mxVR.reset(w.id,b,ut,u);f(`world`);let ft='],
 ['q.setWorldObjects(pt().filter(e=>!e.pushable)),On.stop()', 'w?.id?.startsWith("mx-vr-")&&window.mxVR.reset(w.id,b,ut,u),q.setWorldObjects(pt().filter(e=>!e.pushable)),On.stop()'],
 ['let i=je.update(q.getPose()', 'if(w?.id?.startsWith("mx-vr-")&&T.status==="running")window.mxVR.update(w.id,b,ut,u,q.getPose());let i=je.update(q.getPose()'],
 ['T.observePractice(H,Ae,{seconds:e','T.observePractice(H,Ae,{...window.mxVR.sample(b),seconds:e'],
 ['ln.textContent=R.allMagnets.length?', 'ln.textContent=w.id.startsWith("mx-vr-")?w.description:R.allMagnets.length?']
 ];
 for(const [before,after] of patches){if(!app.includes(before))throw Error(before);app=app.replace(before,after)}
 fs.writeFileSync(appFile,app);
}

if(!app.includes('mxTrainingFrame')){
 const patches=[
  ['if(w?.arenaSize){let e=w.arenaSize','const trainFrame=window.mxTrainingFrame(b);if(trainFrame)U=trainFrame.edges;else if(w?.arenaSize){let e=w.arenaSize'],
  ['points:U,metric:w?.id','points:U,training:trainFrame,metric:!!trainFrame||w?.id'],
  ['new kt(it,it)','new kt(trainFrame?.width??it,trainFrame?.depth??it)'],
  ['if(at.rotation.x=-Math.PI/2,at.receiveShadow','if(trainFrame)at.position.set(trainFrame.x,0,trainFrame.z);if(at.rotation.x=-Math.PI/2,at.receiveShadow'],
  ['u.add(new bt(it,it,','u.add(trainFrame?trainFrame.grid(bt):new bt(it,it,'],
  ['perspective(){if(!this.lockedOrbit){','perspective(){if(this.layout.training&&!this.lockedOrbit){this.enableOrbit();this.currentMode="3d";this.layout.training.fit(this.camera,this.controls);this.controls.update();return}if(!this.lockedOrbit){'],
  ['this.camera.updateProjectionMatrix(),(this.usingOverview||','this.camera.updateProjectionMatrix(),this.layout.training&&this.currentMode==="3d"?this.perspective():(this.usingOverview||']
 ];
 for(const [before,after] of patches){if(!app.includes(before))throw Error(before);app=app.replace(before,after)}
 fs.writeFileSync(appFile,app);
}
await import('./robocode-studio.mjs');

app=app.replace('if(window.mxVR.has(w?.id)){K.group.metricField=true;K.group.swapMindxBody(w.model)}','K.group.field=w;if(window.mxVR.has(w?.id))K.group.metricField=true;');
fs.writeFileSync(appFile,app);

const customScript='<script src="/robot-models/custom-fields.js"></script>';
const htmlPath=base+'index.html';
const htmlSource=fs.readFileSync(htmlPath,'utf8');
if(!htmlSource.includes(customScript))fs.writeFileSync(htmlPath,htmlSource.replace('</head>',customScript+'</head>'));
const customPolicy=base+'assets/'+fs.readdirSync(base+'assets').find(f=>/^map-policy-.*[.]js$/.test(f));
fs.writeFileSync(customPolicy,fs.readFileSync(customPolicy,'utf8').replace('difficulty:xr[e.id]??','difficulty:e.difficulty??xr[e.id]??').replace('sr.push(...ar());var cr=', 'sr.push(...ar());window.mxCustomField?.(sr);var cr='));

fs.writeFileSync(appFile,app.replace('src:"/blocky/previews/"+e+".webp"','src:e.startsWith("custom-")?Wi(e):"/blocky/previews/"+e+".webp"'));
