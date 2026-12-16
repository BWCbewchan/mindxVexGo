import type {Page} from "./deck";
export type DeliveryPose={x:number;z:number;heading:number};
type Point={x:number;z:number};
export type DeliveryCourse={title:string;start:DeliveryPose;goals:Point[];obstacles:Point[]};
export const deliveryCourses:Record<string,DeliveryCourse>={
 corner:{title:"Rẽ góc vuông",start:{x:1,z:4.5,heading:0},goals:[{x:3,z:4.5},{x:3,z:2},{x:5,z:2}],obstacles:[]},
 straight:{title:"Lái liên tục rồi dừng",start:{x:1,z:3,heading:0},goals:[{x:5.5,z:3}],obstacles:[]},
 zigzag:{title:"Giao sách qua ba trạm",start:{x:1,z:2,heading:0},goals:[{x:3,z:2},{x:3,z:4},{x:5,z:4},{x:5,z:1}],obstacles:[{x:4,z:3},{x:6,z:3}]},
};
export function isDeliveryLab(lab:Page["lab"]){return !!lab?.challenge?.startsWith("semib02-")&&Object.hasOwn(deliveryCourses,lab.challenge.slice(8));}
export type DeliveryOp={kind:"speed"|"turnSpeed"|"distance"|"drive"|"turn"|"wait"|"stop";value:number;id:string;cpp:string};
export type DeliveryStep={a:DeliveryPose;b:DeliveryPose;seconds:number;id:string};
const range:Record<DeliveryOp["kind"],[number,number]>={speed:[1,100],turnSpeed:[1,100],distance:[-10000,10000],drive:[-1,1],turn:[-360,360],wait:[0,20],stop:[0,0]};
export function planDelivery(course:DeliveryCourse,ops:DeliveryOp[]){
 if(!Array.isArray(ops)||!ops.length||ops.length>40)throw Error("Nối từ 1 đến 40 lệnh vào khối bắt đầu.");
 let pose={...course.start}, speed=50, turnSpeed=50, driving=0, seconds=0;
 const steps:DeliveryStep[]=[];
 for(const op of ops){
  if(!Object.hasOwn(range,op.kind)||!Number.isFinite(op.value)||op.value<range[op.kind][0]||op.value>range[op.kind][1])throw Error("Thông số ngoài phạm vi mô phỏng.");
  let next={...pose},elapsed=0.15,dist=0;
  switch(op.kind){
   case "speed": speed=op.value;break;
   case "turnSpeed":turnSpeed=op.value;break;
   case "drive":driving=op.value;break;
   case "stop":driving=0;break;
   case "distance":driving=0;dist=op.value/1000;elapsed=Math.max(.15,Math.abs(dist)/(speed*.015));break;
   case "turn":driving=0;next.heading+=op.value;elapsed=Math.max(.15,Math.abs(op.value)/(turnSpeed*2.4));break;
   case "wait":dist=driving*speed*.015*op.value;elapsed=Math.max(.15,op.value);break;
  }
  next.x+=Math.cos(pose.heading*Math.PI/180)*dist;next.z+=Math.sin(pose.heading*Math.PI/180)*dist;
  seconds+=elapsed;if(seconds>45)throw Error("Lượt chạy dài quá 45 giây. Kiểm tra quãng đường hoặc thời gian chờ.");
  steps.push({a:pose,b:next,seconds:elapsed,id:op.id});pose=next;
 }
 return {steps,driving:driving!==0};
}
export function positionAt(step:DeliveryStep,t:number):DeliveryPose{
 return {x:step.a.x+(step.b.x-step.a.x)*t,z:step.a.z+(step.b.z-step.a.z)*t,heading:step.a.heading+(step.b.heading-step.a.heading)*t};
}
export const distanceTo=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
export function routeSample(course:DeliveryCourse,p:DeliveryPose,visited:number){
 const outside=p.x<.15||p.x>6.85||p.z<.15||p.z>5.85;
 const hit=course.obstacles.some(o=>Math.abs(o.x-p.x)<.38&&Math.abs(o.z-p.z)<.38);
 return {visited:visited<course.goals.length&&distanceTo(p,course.goals[visited])<=.25?visited+1:visited,hit,outside};
}
export function deliveryVerdict(course:DeliveryCourse,visited:number,pose:DeliveryPose,driving:boolean){
 const gap=distanceTo(course.goals.at(-1)!,pose);
 return {gap,passed:!driving&&visited===course.goals.length&&gap<=.25};
}
