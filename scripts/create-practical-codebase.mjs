import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {attachmentReferences,worldReference,matingPose} from '../public/assembly/mating.js';
import {compatibleReferences,insertionLimit} from '../public/assembly/connector-policy.js';
import {analyzeCollisions} from '../public/assembly/collision.js';
import {seatedConnections,reviewMechanics} from '../public/assembly/assembly-review.js';
import {defaultKitProfile,kitReport} from '../public/assembly/kit-policy.js';
import {driveStack,rotatedDrive} from '../public/assembly/drive-preview.js';

const output='artifacts/assembly-practical-review';await fs.mkdir(output,{recursive:true});
const catalog=JSON.parse(await fs.readFile('public/assembly/parts.json','utf8'));
const refs=JSON.parse(await fs.readFile('public/assembly/connectors.json','utf8')).parts;
const parts=[],pages={},notes=[],V=a=>new T.Vector3(...a),D=T.MathUtils.radToDeg;
function basis(x,y,z){const m=new T.Matrix4().makeBasis(V(x),V(y),V(z)),e=new T.Euler().setFromRotationMatrix(m,'XYZ');return [e.x,e.y,e.z].map(D);}
function add(sku,id,position,rotation=[0,0,0],page){const p={id,sku,label:catalog.find(row=>row.id===sku).name,position,rotation};parts.push(p);pages[id]=page;return p;}
function connect(p,target,{sourceId,targetId,depthHint}={}){
 const options=[];
 for(const a of attachmentReferences(refs[p.sku]))for(const b of attachmentReferences(refs[target.sku])){
  if(sourceId&&a.id!==sourceId||targetId&&b.id!==targetId||!compatibleReferences(a,b,p.sku,target.sku))continue;
  const from=worldReference(p,a),to=worldReference(target,b),delta=from.point.clone().sub(to.point),depth=-delta.dot(to.normal),gap=delta.addScaledVector(to.normal,depth).length();
  if(from.normal.dot(to.normal)>-.999999||gap>.002||depth<-.001||depth>insertionLimit(a,b)+.001)continue;
  if(depthHint!==undefined&&Math.abs(depth-depthHint)>.002)continue;
  options.push({a,b,depth:Math.max(0,Math.min(depth,insertionLimit(a,b))),gap,score:gap+Math.abs(depth-(depthHint??depth))});
 }
 options.sort((a,b)=>a.score-b.score);const best=options[0];assert.ok(best,`No exact CAD joint: ${p.id} → ${target.id}`);
 const pose=matingPose(p,best.a,target,best.b,{depth:best.depth});assert.ok(V(pose.position).distanceTo(V(p.position))<.002);
 Object.assign(p,pose);p.mate={target:target.id,sourceRef:best.a.id,targetRef:best.b.id,depth:best.depth,twist:0,flip:false};return p;
}
const RP='228-2500-2260',pin=(id,x,y,z,rotation,target,page)=>connect(add(RP,id,[x,y,z],rotation,page),target,{sourceId:'1',depthHint:4.7318});
const plateZ=53.975, motorY=25.25,plateY=31.6;
const left=add('228-2500-043','left-side-plate',[0,plateY,-plateZ],[90,0,0],3);
connect(add('228-2500-2258','left-axle-end-stop',[-31.75,motorY,-57.15],[-90,0,0],3),left,{sourceId:'1',depthHint:4.572});
const greenPinsL=[[-44.45,12.55],[-44.45,25.25],[-19.05,12.55],[-19.05,25.25]].map(([x,y],i)=>pin('left-bearing-pin-'+i,x,y,-50.8,[90,0,0],left,5));
const greenL=connect(add('228-2500-018','left-free-axle-bearing',[-31.75,18.9,-47.625],[90,0,0],5),greenPinsL[0],{targetId:'4',depthHint:4.7318});
const yellowL=connect(add('228-2500-2295','left-battery-support',[19.05,50.65,-50.8],[-90,0,0],7),left,{sourceId:'22',depthHint:2.2});
const mountPoints=[[12.7,18.9],[12.7,31.6],[38.1,18.9],[38.1,31.6]];
const motorPinsL=mountPoints.map(([x,y],i)=>pin('left-motor-mount-'+i,x,y,-50.8,[90,0,0],left,9));
const motorL=connect(add('269-6690-000','left-motor',[31.75,motorY,-19.05],[0,0,0],11),motorPinsL[0],{sourceId:'7',targetId:'4',depthHint:4.7318});
const backPins=[18.9,31.6].map((y,i)=>pin('motor-back-link-'+i,12.7,y,0,[90,0,0],motorL,13));
const motorR=connect(add('269-6690-000','right-motor',[31.75,motorY,19.05],[180,0,0],37),backPins[0],{sourceId:'14',targetId:'4',depthHint:4.7318});
const motorPinsR=mountPoints.map(([x,y],i)=>pin('right-motor-mount-'+i,x,y,50.8,[90,0,0],motorR,27));
const right=connect(add('228-2500-043','right-side-plate',[0,plateY,plateZ],[-90,0,0],37),motorPinsR[0],{targetId:'4',depthHint:4.7318});
connect(add('228-2500-2258','right-axle-end-stop',[-31.75,motorY,57.15],[90,0,0],21),right,{sourceId:'1',depthHint:4.572});
const greenPinsR=[[-44.45,12.55],[-44.45,25.25],[-19.05,12.55],[-19.05,25.25]].map(([x,y],i)=>pin('right-bearing-pin-'+i,x,y,50.8,[-90,0,0],right,23));
const greenR=connect(add('228-2500-018','right-free-axle-bearing',[-31.75,18.9,47.625],[-90,0,0],23),greenPinsR[0],{targetId:'4',depthHint:4.7318});
const yellowR=connect(add('228-2500-2295','right-battery-support',[6.35,50.65,50.8],[-90,0,180],25),right,{sourceId:'22',depthHint:2.2});

// Vertical crossbeam occupies the 6.5 mm gap between the motor case and the
// free wheel swept volume. All coordinates follow original CAD hole pitch.
const bluePinsL=[37.95,50.65].map((y,i)=>pin('left-crossbrace-pin-'+i,-19.05,y,-50.8,[90,0,0],left,15));
const blueL=connect(add('228-2500-2296','left-crossbrace-corner',[-6.35,50.65,-44.45],basis([0,1,0],[1,0,0],[0,0,-1]),17),bluePinsL[0],{targetId:'4',depthHint:4.7318});
const bridge=connect(add('228-2500-023','vertical-crossbrace',[-3.175,44.3,0],basis([0,0,1],[1,0,0],[0,1,0]),17),blueL,{targetId:'24',depthHint:2.2});
const bluePinsR=[37.95,50.65].map((y,i)=>pin('right-crossbrace-pin-'+i,-19.05,y,50.8,[-90,0,0],right,37));
const blueR=connect(add('228-2500-2296','right-crossbrace-corner',[-6.35,37.95,44.45],basis([0,-1,0],[1,0,0],[0,0,1]),37),bridge,{sourceId:'24',depthHint:2.2});

// Two bearing bores, two end stops, and two collars provide separate support,
// shaft retention and free hub running clearance.
const axle=connect(add('228-2500-124','free-wheel-axle',[-31.75,motorY,0],[90,0,0],33),greenL,{sourceId:'square-shaft-end-a',depthHint:4.572});
const freeWheel=connect(add('228-2500-1384','free-wheel',[-31.75,motorY,-9.525],[90,0,0],31),axle,{sourceId:'11',targetId:'square-shaft-end-a'});
const standLocations=[[-6.35,-6.35],[-6.35,6.35],[6.35,-6.35],[6.35,6.35]];
const stands=standLocations.map(([dx,dy],i)=>connect(add('228-2500-2269','pulley-standoff-'+i,[-31.75+dx,motorY+dy,6.35],[90,0,0],31),freeWheel,{sourceId:'1',depthHint:2.2}));
const pulley=connect(add('228-2500-165','free-wheel-pulley',[-31.75,motorY,9.525],[90,0,0],31),stands[0],{targetId:'4',depthHint:2.2});
connect(add('228-2500-143','free-axle-left-collar',[-31.75,motorY,-15.286],[180,0,0],35),axle,{sourceId:'square-hole-front',targetId:'square-shaft-end-a'});
connect(add('228-2500-143','free-axle-right-collar',[-31.75,motorY,16.175],[0,0,0],35),axle,{sourceId:'square-hole-front',targetId:'square-shaft-end-b'});

for(const [side,motor,sign] of [['left',motorL,-1],['right',motorR,1]]){
 const shaft=connect(add('228-2500-2234',side+'-drive-shaft',[31.75,motorY,sign*48.519],[sign<0?90:-90,0,0],9),motor,{sourceId:'short-drive-end',targetId:'motor-output',depthHint:4.572});
 // Hub is 6.35 mm thick. The tire envelope is NOT the back face of its bore.
 connect(add('228-2500-1383',side+'-drive-wheel',[31.75,motorY,sign*60.5],[sign<0?-90:90,0,0],39),shaft,{sourceId:'square-hole-front',targetId:'square-long-shaft-end'});
 connect(add('228-2500-143',side+'-drive-collar',[31.75,motorY,sign*67.15],[sign<0?180:0,0,0],39),shaft,{sourceId:'square-hole-front',targetId:'square-long-shaft-end'});
}
const batteryPins=[];for(const x of [6.35,19.05])for(const [z,support] of [[-31.75,yellowL],[31.75,yellowR]])batteryPins.push(pin('battery-pin-'+x+'-'+z,x,57.0,z,[0,0,0],support,45));
const battery=connect(add('269-6686-000','battery',[0,76.224,0],[-90,0,0],45),batteryPins[0],{targetId:'4',depthHint:4.7318});
const brainPins=[];for(const x of [-19.05,19.05])for(const z of [-31.75,31.75])brainPins.push(pin('brain-pin-'+x+'-'+z,x,76.348,z,[0,0,0],battery,47));
const brain=connect(add('269-6685-000','brain',[0,89.048,0],[-90,0,90],47),brainPins[0],{targetId:'4',depthHint:4.7318});

const models=new Map(),objects=new Map();
for(const p of parts){
 if(!models.has(p.sku)){const bytes=await fs.readFile(`public/assembly/parts/${p.sku}/model.glb`);const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');gltf.scene.updateMatrixWorld(true);
  if(p.sku.startsWith('269-')&&p.sku!=='269-6685-000'){const region=new T.Box3();for(const r of refs[p.sku])region.expandByPoint(V(r.point).multiplyScalar(.001));region.expandByScalar(.008);gltf.scene.traverse(mesh=>{if(!mesh.isMesh)return;const b=new T.Box3().setFromObject(mesh),s=b.getSize(new T.Vector3()),d=[s.x,s.y,s.z].sort((a,b)=>a-b);mesh.userData.cable=(p.sku==='269-6686-000'&&b.max.y>.039)||(d[2]>.08&&d[1]<.012)||!region.intersectsBox(b);});}
  models.set(p.sku,gltf.scene);
 }
 const object=models.get(p.sku).clone(true);object.position.fromArray(p.position.map(v=>v*.001));object.rotation.set(...p.rotation.map(T.MathUtils.degToRad));object.updateMatrixWorld(true);objects.set(p.id,object);
}
const fit=analyzeCollisions(parts,objects,{references:refs}),contacts=seatedConnections(parts,refs),mechanics=reviewMechanics(parts,refs,contacts),kit=defaultKitProfile(catalog,'vexgo'),inventory=kitReport(parts,catalog,kit).filter(row=>row.used);
const audit={parts:parts.length,penetrations:fit.issues.filter(issue=>issue.kind==='penetration'),mechanics,shortages:inventory.filter(row=>row.remaining<0),contacts:contacts.length,sourcePages:pages,axialStacks:{freeAxle:{length:99.822,bearings:[[-49.911,-45.339],[45.339,49.911]],endStops:[-51.689,51.689],maximumAxialTravelPerSide:1.778,minimumOppositeBearingEngagement:2.794,hubRunningGaps:[.3,.3]},drive:{motorEngagement:4.572,plateBearing:4.572,plateToWheelClearance:.3,hubThickness:6.35,hubToCollarClearance:.3,collarEngagement:6.35}},status:'quantity/CAD checks; no physical test'};
audit.independentMounts=Object.fromEntries([motorL,motorR,battery,brain,greenL,greenR].map(p=>[p.id,new Set(contacts.filter(c=>c.part===p.id&&parts.find(q=>q.id===c.target)?.sku===RP).map(c=>c.target)).size]));
for(const p of [motorL,motorR,battery,brain,greenL,greenR])assert.ok(audit.independentMounts[p.id]>=4,p.id+' must have four independent pin mounts');
if(process.argv.includes('--sweep')){
 audit.sweeps=[];
 const stacks=[driveStack(parts,contacts,refs,motorL.id),driveStack(parts,contacts,refs,motorR.id),{motor:null,ids:['free-wheel','free-wheel-pulley',...stands.map(p=>p.id)],point:V([-31.75,motorY,0]),normal:V([0,0,1])}];
 for(const [index,stack] of stacks.entries()){
  assert.ok(stack);const outcomes=[];
  for(let angle=0;angle<360;angle+=15){const sample=rotatedDrive(parts,stack,angle);for(const p of sample){const object=objects.get(p.id);object.position.fromArray(p.position.map(v=>v*.001));object.rotation.set(...p.rotation.map(T.MathUtils.degToRad));object.updateMatrixWorld(true);}const check=analyzeCollisions(sample,objects,{references:refs});outcomes.push({angle,penetrations:check.issues.filter(issue=>issue.kind==='penetration').map(issue=>issue.key)});}
  audit.sweeps.push({assembly:stack.motor||'free-wheel',outcomes});console.log('Sweep '+index+': '+outcomes.filter(row=>row.penetrations.length).length+' / '+outcomes.length+' obstructed angles');
 }
}
await fs.writeFile(output+'/recipe.json',JSON.stringify(parts,null,2),'utf8');await fs.writeFile(output+'/cad-audit.json',JSON.stringify(audit,null,2),'utf8');await fs.writeFile(output+'/bom.json',JSON.stringify(inventory,null,2),'utf8');
console.log(JSON.stringify({parts:parts.length,penetrations:audit.penetrations,mechanics,shortages:audit.shortages,contacts:contacts.length},null,2));
