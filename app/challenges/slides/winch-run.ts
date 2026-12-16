export type WinchOp={kind:"speed"|"spin"|"wait"|"stop";value:number;id:string;cpp:string};
export type WinchPart={start:number;end:number;angleStart:number;angleEnd:number;duration:number;id:string;moving:boolean};
export const winchStart=90,winchMin=20,winchMax=160;
export function planWinch(ops:WinchOp[]){
 if(!Array.isArray(ops)||ops.length<1||ops.length>30)throw Error("Dùng từ 1 đến 30 khối trong mô phỏng tời.");
 let speed=30,direction=0,length=winchStart,angle=0,t=0,limit=false;
 const steps:WinchPart[]=[];
 for(const op of ops){
  if(!Number.isFinite(op.value))throw Error("Thông số không hợp lệ.");
  let seconds=.19,end=length,gear=angle,moving=false;
  if(op.kind==="speed"){if(op.value<1||op.value>100)throw Error("Tốc độ mô phỏng từ 1% đến 100%.");speed=op.value;}
  else if(op.kind==="spin"){if(op.value!==1&&op.value!==-1)throw Error("Chọn chiều quay.");direction=op.value;}
  else if(op.kind==="stop"){direction=0;}
  else if(op.kind==="wait"){
   if(op.value<0||op.value>12)throw Error("Mỗi lệnh Wait từ 0 đến 12 giây.");
   seconds=Math.max(.19,op.value);moving=direction!==0&&op.value>0;
   if(moving){
    const rate=-direction*speed*.75,delta=rate*op.value;
    end=Math.max(winchMin,Math.min(winchMax,length+delta));
    const elapsed=Math.abs((end-length)/rate);
    seconds=Math.max(.19,Math.min(seconds,elapsed));
    angle+=direction*elapsed*speed*.14;gear=angle;
    limit=Math.abs(end-(length+delta))>.001;
   }
  }else throw Error("Khối lệnh này không hỗ trợ mô phỏng tời.");
  t+=seconds;if(t>35)throw Error("Lượt chạy tối đa 35 giây để kiểm tra an toàn.");
  steps.push({start:length,end,angleStart:steps.at(-1)?.angleEnd??0,angleEnd:gear,duration:seconds,id:op.id,moving});
  length=end;if(limit)break;
 }
 return {steps,limit,missingStop:direction!==0,length,passed:!limit&&direction===0&&Math.abs(length-winchStart)>1};
}
export const winchLabSlug="semib03-winch";
