import type {Deck,Page} from "./deck";

export const windExercises = [
 {id:1,label:"Chạm Touch LED để cối quay",detail:"Brain hiện READY, sau khi chạm thì cối quay và hiện RUN."},
 {id:2,label:"Nhấn Bumper để cối dừng",detail:"Nối tiếp bài 1, nhấn Bumper để motor dừng và Brain hiện STOP."},
 {id:3,label:"Sửa lỗi cối quay quá sớm",detail:"Sắp lại các khối lệnh để cối chờ đúng tín hiệu rồi mới chạy."},
] as const;
export type WindExercise=(typeof windExercises)[number]["id"];
export type LabAuthorMode="insert"|"attach";
export const validWindExercise=(n:number):n is WindExercise=>windExercises.some(x=>x.id===n);
export type WindLabPresets=Record<string,{task:Page;answer:Page}>;

export function pairedLab(a:Page["lab"],b:Page["lab"]){
 return !!a&&!!b&&a.id===b.id&&a.challenge===b.challenge&&a.solution!==b.solution
  &&(a.instance||undefined)===(b.instance||undefined);
}
export function labPartner(pages:Page[],index:number){
 const lab=pages[index]?.lab;
 if(!lab)return null;
 const neighbor=index+(lab.solution?-1:1);
 return pairedLab(lab,pages[neighbor]?.lab)?neighbor:null;
}
export function canAttachWindLab(pages:Page[],index:number){
 return !!pages[index]?.items.length&&!!pages[index+1]?.items.length&&!pages[index].lab&&!pages[index+1].lab;
}
export function authorWindLab(deck:Deck,index:number,exercise:WindExercise,mode:LabAuthorMode,instance:string,preset?:{task:Page;answer:Page},minutes=0){
 if(!Number.isInteger(index)||!deck.pages[index]||!validWindExercise(exercise)||!instance)throw Error("Chưa chọn được trang hoặc nhiệm vụ.");
 if(mode==="attach"){
  if(!canAttachWindLab(deck.pages,index))throw Error("Cần hai trang có nội dung liền nhau và chưa gắn lab.");
  return {index,pages:deck.pages.map((p,i)=>i===index||i===index+1?{...p,lab:{id:exercise,solution:i===index+1,instance}}:p)};
 }
 if(!preset||!pairedLab(preset.task.lab,preset.answer.lab)||preset.task.lab?.id!==exercise||preset.task.lab.solution)
  throw Error("Không tải được đúng mẫu lab.");
 if(![0,5,10,15,25].includes(minutes)||deck.pages.length>148)throw Error("Không thể thêm cặp lab: kiểm tra thời lượng hoặc số trang.");
 const pages=deck.pages.slice();
 const newAt=Math.max(index,labPartner(pages,index)??index)+1;
 const make=(source:Page,solution:boolean):Page=>{
  const page=structuredClone(source);
  page.lab={id:exercise,solution,instance};
  page.items=page.items.flatMap(item=>item.countdown
    ?minutes?[{...item,countdown:{...item.countdown,name:"Lab cối xoay "+exercise,seconds:minutes*60}}]:[]
    :[item]);
  return page;
 };
 pages.splice(newAt,0,make(preset.task,false),make(preset.answer,true));
 return {index:newAt,pages};
}
