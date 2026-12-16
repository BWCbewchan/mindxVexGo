import type {Deck,Page,Item} from "./deck";
import {labPartner,authorWindLab,type WindExercise,type WindLabPresets} from "./lab-author";
import {winchLabSlug} from "./winch-run";

export const studioModels=[
 {id:"wind",label:"Cối xoay gió",thumb:"/slides/studio-models/wind.png"},
 {id:"m-semib02",label:"Xe giao hàng",thumb:"/slides/studio-models/delivery.png"},
 {id:"m-semib03",label:"Tời cuốn dây",thumb:"/slides/studio-models/winch.png"},
 {id:"228-2560",label:"Smart Motor",thumb:"/slides/studio-models/motor.png"},
 {id:"228-2677",label:"Bumper Switch",thumb:"/slides/studio-models/bumper.png"},
 {id:"228-3010",label:"Touch LED",thumb:"/slides/studio-models/touch.png"},
] as const;
export type StudioModel=typeof studioModels[number];
export type LabInsertMode="one"|"insert"|"attach";
export const studioLabs=[
 {key:"wind-1",id:1,group:"SEMIB 01",label:"Cối xoay: Chạm Touch LED",task:"Chạm Touch LED để cánh quạt quay và Brain hiện RUN.",model:0},
 {key:"wind-2",id:2,group:"SEMIB 01",label:"Cối xoay: Nhấn Bumper",task:"Nhấn Bumper để dừng cánh quạt.",model:0},
 {key:"wind-3",id:3,group:"SEMIB 01",label:"Cối xoay: Sửa chạy quá sớm",task:"Sắp lại các khối để cối chờ đúng tín hiệu.",model:0},
 {key:"delivery-corner",id:1,group:"SEMIB 02",label:"Xe giao hàng: Rẽ góc vuông",task:"Chạy qua hai trạm và dừng ở đích.",model:1,challenge:"semib02-corner"},
 {key:"delivery-straight",id:2,group:"SEMIB 02",label:"Xe giao hàng: Chạy rồi dừng",task:"Dùng Drive, Wait và Stop để dừng đúng vạch.",model:1,challenge:"semib02-straight"},
 {key:"delivery-zigzag",id:3,group:"SEMIB 02",label:"Xe giao hàng: Qua ba trạm",task:"Rẽ theo tuyến, qua ba trạm và tránh vật cản.",model:1,challenge:"semib02-zigzag"},
 {key:"winch",id:1,group:"SEMIB 03",label:"Tời: Cuốn, nhả và dừng dây",task:"Đổi chiều quay hoặc thời gian, quan sát dây rồi dừng motor.",model:2,challenge:winchLabSlug},
] as const;
export type StudioLab=typeof studioLabs[number];
export function labCaption(page:Page){
 const lab=page.lab;if(!lab)return "";
 const entry=studioLabs.find(x=>x.id===lab.id&&("challenge"in x?x.challenge===lab.challenge:!lab.challenge));
 return entry?.label??"Lab RoboCode 3D";
}
export function addStudioLab(deck:Deck,index:number,key:string,mode:LabInsertMode,instance:string,presets?:WindLabPresets,minutes=0){
 const preset=studioLabs.find(x=>x.key===key), current=deck.pages[index];
 if(!preset||!current||!instance||![0,5,10,15,25].includes(minutes))throw Error("Chưa chọn được một mẫu lab hợp lệ.");
 const challenge="challenge"in preset?{challenge:preset.challenge}:{};
 const label=(solution:boolean)=>({id:preset.id,solution,instance,...challenge});
 if(mode==="one"||mode==="attach"){
  if(current.lab||mode==="attach"&&(!deck.pages[index+1]?.items.length||deck.pages[index+1].lab))throw Error("Trang đang chọn đã gắn lab hoặc không đủ hai trang trống lab.");
  const pages=deck.pages.map((p,i)=>i===index||mode==="attach"&&i===index+1?{...p,lab:label(i!==index),...(minutes&&!p.timer&&!p.items.some(x=>x.countdown)?{timer:{name:preset.label,minutes}}:{})}:p);
  return {index,pages};
 }
 if(deck.pages.length>148)throw Error("Bài đã gần giới hạn 150 trang.");
 if(!("challenge"in preset))return authorWindLab(deck,index,preset.id as WindExercise,"insert",instance,presets?.[String(preset.id)],minutes);
 const model=studioModels[preset.model],pages=deck.pages.slice(),newAt=Math.max(index,labPartner(pages,index)??index)+1;
 const make=(solution:boolean):Page=>{
  const text=(x:number,y:number,w:number,h:number,text:string,size:number,color="#142849"):Item=>({x,y,w,h,text,size,color,bold:true,middle:true});
  return {bg:"#F6F8FE",lab:label(solution),...(minutes?{timer:{name:preset.label,minutes}}:{}),items:[
   {x:0,y:0,w:18,h:720,fill:"#500CBC"},
   text(54,41,1010,38,preset.group+"  ·  "+(solution?"ĐÁP ÁN":"NHIỆM VỤ"),20,"#500CBC"),
   text(54,95,959,94,preset.label,44),
   {x:54,y:208,w:532,h:379,fill:"#E9E1F6",round:true},
   text(85,247,475,175,solution?"Mở khối mẫu rồi chạy để đối chiếu.":preset.task,34),
   {x:87,y:474,w:457,h:58,fill:"#142849",round:true},
   {...text(94,474,444,58,solution?"CHẠY ĐÁP ÁN 3D":"LẬP TRÌNH VÀ CHẠY 3D",23,"#FFFFFF"),align:"center",labLaunch:true},
   {x:624,y:216,w:594,h:374,image:model.thumb,cad:model.id,name:model.label},
  ]};
 };
 pages.splice(newAt,0,make(false),make(true));return {index:newAt,pages};
}
