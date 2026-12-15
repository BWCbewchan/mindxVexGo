import {worldReference,matingPose} from './mating.js';

const WHEEL='228-2500-1384', PULLEY='228-2500-165', POST='228-2500-2269';
// GO blue wheel + orange pulley, steps 31–32. Identify the assembly in world
// coordinates, independent of project IDs, mirrored placement or layer order.
export function hubIssues(parts,refs,contacts){
 const issues=[],wheels=parts.filter(p=>p.sku===WHEEL);
 if(!wheels.length||!refs[POST]||!refs[PULLEY])return issues;
 const ends=refs[POST].filter(r=>r.kind==='pin'&&r.normal[1]===1&&r.point[1]>0);
 if(!ends.length)return issues;
 const postIds=new Set(parts.filter(p=>p.sku===POST).map(p=>p.id));
 const center=p=>worldReference(p,{point:[0,0,0],normal:[0,1,0]});
 const diagonal=r=>r.kind==='hole'&&Math.abs(Math.abs(r.point[0])-6.35)<.01&&Math.abs(Math.abs(r.point[2])-6.35)<.01;
 for(const wheel of wheels){
  const hub=center(wheel);
  const holes=refs[WHEEL].filter(r=>diagonal(r)&&r.normal[1]>0);
  if(holes.length!==4)continue;
  for(const pulley of parts.filter(p=>p.sku===PULLEY)){
   const face=center(pulley);
   if(Math.abs(face.normal.dot(hub.normal))<.999||face.point.distanceTo(hub.point.clone().addScaledVector(hub.normal,19.05))>.25)continue;
   const sockets=refs[PULLEY].filter(diagonal).map(ref=>({ref,...worldReference(pulley,ref)})).filter(s=>s.normal.dot(hub.normal)<-.999);
   const missing=[],additions=[];
   for(const hole of holes){
    const at=worldReference(wheel,hole).point;
    const socket=sockets.find(s=>s.point.distanceTo(at.clone().addScaledVector(hub.normal,14.478))<=.25);
    const attached=contacts.filter(c=>c.part===wheel.id&&c.sourceRef===hole.id);
    const opposite=socket?contacts.filter(c=>c.part===pulley.id&&c.sourceRef===socket.ref.id):[];
    if(attached.some(c=>postIds.has(c.target)&&opposite.some(o=>o.target===c.target&&o.targetRef!==c.targetRef)))continue;
    missing.push(hole.id);
    if(!socket||attached.length||opposite.length)continue;
    const post={sku:POST,label:'Blue Standoff',rotation:[0,0,0],position:[0,0,0]};
    const mate={target:wheel.id,sourceRef:ends[0].id,targetRef:hole.id,depth:2.2,twist:0,flip:false};
    Object.assign(post,matingPose(post,ends[0],wheel,hole,mate),{mate});
    if(wheel.groupId&&wheel.groupId===pulley.groupId)post.groupId=wheel.groupId;
    additions.push(post);
   }
   if(missing.length)issues.push({kind:'hub',ids:[wheel.id,pulley.id],missing,
    additions:additions.length===missing.length?additions:[],
    message:`Bánh xanh và puly cam · ${4-missing.length}/4 trụ khớp hai đầu. Kiểm tra lỗ ${missing.join(', ')} trên bánh.`});
  }
 }
 return issues;
}
