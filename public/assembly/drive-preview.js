import * as THREE from 'three';
import {worldReference} from './mating.js';
import {PLATFORM} from './platform.js';
// VEX IQ spur gears. Pitch diameter in mm = teeth * 25.4 / diametral pitch.
const gears=new Map([['213',12],['227',24],['214',36],['228',48],['215',60],['461',15],['462',36]]
 .map(([code,teeth])=>['228-2500-'+code,{teeth,pitch:code.startsWith('4')?34:24}]));

export function driveStack(parts,connections,references,selectedId){
 const byId=new Map(parts.map(p=>[p.id,p]));
 const edges=new Map(parts.map(p=>[p.id,[]]));
 const connect=(a,b,ratio,point=null)=>{
  edges.get(a).push({id:b,ratio,point});
  edges.get(b).push({id:a,ratio:1/ratio,point:point?new THREE.Vector3().fromArray(byId.get(a).position):null});
 };
 for(const c of connections){
  const source=references[byId.get(c.part)?.sku]?.find(r=>r.id===c.sourceRef);
  const target=references[byId.get(c.target)?.sku]?.find(r=>r.id===c.targetRef);
  if(source?.profile==='square-drive'&&target?.profile==='square-drive'&&!source.internalFace&&!target.internalFace)connect(c.part,c.target,1);
 }
 const wheels=[];
 for(const p of parts){
  const gear=gears.get(p.sku);
  if(!gear)continue;
  const bore=references[p.sku]?.find(r=>r.profile==='square-drive');
  if(!bore)continue;
  const normal=worldReference(p,bore).normal,point=new THREE.Vector3().fromArray(p.position);
  for(const other of wheels){
   if(other.pitch!==gear.pitch||Math.abs(normal.dot(other.normal))<.9999)continue;
   const delta=point.clone().sub(other.point),axial=delta.dot(normal);
   const spacing=(gear.teeth+other.teeth)*12.7/gear.pitch;
   if(Math.abs(axial)<4.5&&Math.abs(delta.addScaledVector(normal,-axial).length()-spacing)<.15)
    connect(other.id,p.id,-other.teeth/gear.teeth,point);
  }
  wheels.push({...gear,id:p.id,normal,point});
 }
 const visited=new Set([selectedId]);
 for(const id of visited)for(const edge of edges.get(id)||[])visited.add(edge.id);
 const motors=parts.filter(p=>visited.has(p.id)&&p.sku===PLATFORM.motor);
 if(motors.length!==1)return null;
 const [motor]=motors,socket=references[motor.sku]?.find(r=>r.id==='motor-output');
 if(!socket)return null;
 const axis=worldReference(motor,socket);
 const motion=new Map([[motor.id,{point:axis.point,ratio:1}]]);
 for(const [id,current] of motion){
  for(const edge of edges.get(id)){
   const ratio=current.ratio*edge.ratio;
   if(motion.has(edge.id)){
    if(Math.abs(motion.get(edge.id).ratio-ratio)>1e-6)return {jammed:true};
    continue;
   }
   motion.set(edge.id,{ratio,point:edge.point||current.point});
  }
 }
 motion.delete(motor.id);
 for(const p of parts)if(PLATFORM.electronics.includes(p.sku))motion.delete(p.id);
 return motion.size?{motor:motor.id,ids:[...motion.keys()],motion,point:axis.point,normal:axis.normal}:null;
}
export function rotatedDrive(parts,stack,degrees){
 return parts.map(p=>{
  const pose=structuredClone(p);
  if(!stack.ids.includes(p.id))return pose;
  const {point,ratio}=stack.motion?.get(p.id)??{point:stack.point,ratio:1};
  const q=new THREE.Quaternion().setFromAxisAngle(stack.normal,THREE.MathUtils.degToRad(degrees*ratio));
  pose.position=new THREE.Vector3().fromArray(p.position).sub(point).applyQuaternion(q).add(point).toArray();
  const old=new THREE.Quaternion().setFromEuler(new THREE.Euler(...p.rotation.map(THREE.MathUtils.degToRad)));
  const euler=new THREE.Euler().setFromQuaternion(q.multiply(old));
  pose.rotation=[euler.x,euler.y,euler.z].map(THREE.MathUtils.radToDeg);
  return pose;
 });
}
export function installDrivePreview(api){
 const panel=document.createElement('details');panel.className='assistant-section';panel.id='drive-preview';const summary=document.createElement('summary');summary.textContent='Thử quay cụm truyền động';const help=document.createElement('p');help.textContent='Chọn motor, trục hoặc bánh răng. Thử quay 90° để kiểm tra chiều quay và va chạm.';
 const run=document.createElement('button');run.textContent='Thử quay 90°';run.id='drive-preview-run';const cancel=document.createElement('button');cancel.textContent='Dừng';cancel.id='drive-preview-stop';cancel.disabled=true;const result=document.createElement('p');result.setAttribute('role','status');panel.append(summary,help,run,cancel,result);document.getElementById('connection-review').after(panel);
 let active=false,stop=false;cancel.onclick=()=>{stop=true;};
 run.onclick=async()=>{if(active||api.blocked())return;const parts=structuredClone(api.project().parts),stack=driveStack(parts,api.connections(),api.references,api.selected());if(stack?.jammed){result.textContent='B\u1ed9 truy\u1ec1n b\u1ecb k\u1eb9t do t\u1ec9 s\u1ed1 truy\u1ec1n xung \u0111\u1ed9t.';return;}if(!stack){result.textContent='Chưa tìm thấy chuỗi motor → trục vuông → chi tiết quay được liên kết.';return;}
  api.closePreviews();api.resetInspection();active=true;stop=false;api.setBusy(true);run.disabled=true;cancel.disabled=false;api.detach();
  try{const baseline=await api.check(parts),prior=new Set(baseline.issues.filter(i=>i.kind==='penetration').map(i=>i.key));let passed=true;
   for(let degrees=0;degrees<=90&&!stop;degrees+=5){const sample=rotatedDrive(parts,stack,degrees);for(const p of sample){const obj=api.objects.get(p.id);if(obj)api.transform(obj,p);}const check=await api.check(sample);if(check.issues.some(i=>i.kind==='penetration'&&!prior.has(i.key))){result.textContent=`Phát hiện cấn mới tại ${degrees}°. Vị trí mô hình được giữ nguyên.`;passed=false;break;}result.textContent=`Đang kiểm tra ${degrees}°…`;await new Promise(resolve=>setTimeout(resolve,32));}
   if(passed)result.textContent=stop?'Đã dừng và khôi phục mô hình.':'Đã kiểm tra 19 góc từ 0–90°, chưa phát hiện cấn mới. Tỉ số truyền dựa trên số răng và khoảng cách tâm. Chưa tính tải, ma sát và độ rơ.';
  }catch(error){result.textContent='Chưa kiểm tra được: '+error.message;}
  finally{for(const p of parts){const obj=api.objects.get(p.id);if(obj)api.transform(obj,p);}active=false;api.setBusy(false);run.disabled=false;cancel.disabled=true;api.refresh();}
 };return {active:()=>active};
}
