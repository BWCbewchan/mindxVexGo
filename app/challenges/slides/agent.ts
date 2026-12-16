import type {Deck,Item} from "./deck"

export function audit(deck:Deck){
 const issues:{page:number;message:string;item?:number}[]=[]
 deck.pages.forEach((p,n)=>{
  const warn=(message:string,item?:number)=>issues.push({page:n+1,message,item})
  const lab=p.lab
  if(lab){
   const pair=deck.pages[n+(lab.solution?-1:1)]?.lab
   if(!pair||pair.solution===lab.solution||pair.id!==lab.id||pair.challenge!==lab.challenge||(pair.instance||undefined)!==(lab.instance||undefined))
    warn(lab.solution?"Thiếu nhiệm vụ ngay trước đáp án":"Thiếu đáp án ngay sau nhiệm vụ")
  }
  const visible=p.items.filter(i=>!i.hidden&&!i.groups?.some(g=>g.hidden))
  if(!visible.length)warn("Trang trống")
  if(visible.reduce((n,i)=>n+(i.text?.length||0),0)>450)warn("Nhiều chữ, cân nhắc chuyển vào ghi chú")
  p.items.forEach((i,k)=>{
   if(!visible.includes(i))return
   if((i.text||i.countdown||i.cad||i.video)&&(i.x< -1||i.y< -1||i.x+i.w>1281||i.y+i.h>721||i.w<=0||i.h<=0))warn("Nội dung ngoài khung",k+1)
   if(i.countdown&&!(i.countdown.seconds>0))warn("Đồng hồ chưa đặt thời gian",k+1)
   if((i.video||i.youtube||i.cad)&&!i.image)warn("Thiếu ảnh xem trước",k+1)
  })
 })
 return issues
}
export function patchDeck(deck:Deck,page:number,item:number,patch:Partial<Item>){
 const original=deck.pages[page-1]?.items[item-1]
 if(!original||original.locked||original.groups?.some(g=>g.locked))throw Error("Thành phần bị khóa hoặc không tồn tại")
 for(const [k,v] of Object.entries(patch)){
  if(k==="text"&&typeof original.text==="string"&&typeof v==="string"&&v.trim()&&v.length<=2000)continue
  if(["x","y","w","h","size"].includes(k)&&typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1280&&(!["w","h","size"].includes(k)||v>0))continue
  if(["color","fill"].includes(k)&&typeof v==="string"&&/^#[0-9a-f]{6}$/i.test(v))continue
  throw Error("Thuộc tính không hợp lệ: "+k)
 }
 const next={...original,...patch}
 if(next.x+next.w>1281||next.y+next.h>721)throw Error("Vượt khung 1280 × 720")
 return {...deck,pages:deck.pages.map((p,n)=>n!==page-1?p:{...p,items:p.items.map((i,k)=>k===item-1?next:i)})}
}
export type Addition={page:number;x:number;y:number;w:number;cad?:string;png?:string}
export function addVisual(deck:Deck,a:Addition){
 const p=deck.pages[a.page-1]
 if(!p||![a.page,a.x,a.y,a.w].every(Number.isInteger)||a.x<0||a.y<0||a.w<32||a.w+a.x>1280)throw Error("Vị trí không hợp lệ")
 let item:Item
 if(a.cad){
  const ref=deck.pages.flatMap(p=>p.items).find(i=>i.cad===a.cad&&i.image)
  if(!ref)throw Error("Mô hình chưa có trong bài")
  item={cad:a.cad,image:ref.image,x:a.x,y:a.y,w:a.w,h:a.w*ref.h/ref.w}
 }else{
  if(typeof a.png!=="string"||a.png.length>900000||!/^iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(a.png))throw Error("PNG không hợp lệ")
  const bytes=Uint8Array.from(atob(a.png.slice(0,32)),c=>c.charCodeAt(0))
  const view=new DataView(bytes.buffer)
  item={image:"data:image/png;base64,"+a.png,x:a.x,y:a.y,w:a.w,h:a.w*view.getUint32(20)/view.getUint32(16),name:"Blockly VEX IQ"}
 }
 if(!(item.h>0&&item.y+item.h<=720))throw Error("Hãy giảm chiều rộng hoặc đưa hình lên trên")
 return {...deck,pages:deck.pages.map(v=>v===p?{...p,items:[...p.items,item]}:v)}
}

/** Attach a supported interactive lab to adjacent pages without moving their layout. */
export function attachWindLab(deck:Deck,page:number,exercise:number):Deck{
 if(!Number.isInteger(page)||page<1||page>=deck.pages.length||![1,2,3].includes(exercise))
  throw Error("Cần hai trang liền nhau và một nhiệm vụ cối xoay 1–3.");
 for(const offset of [0,1]){
  const old=deck.pages[page-1+offset].lab;
  if(old&&(old.challenge||old.id!==exercise||old.solution!==Boolean(offset)))
   throw Error("Hai trang đã có một lab khác; không ghi đè.");
 }
 return {...deck,pages:deck.pages.map((p,index)=>index===page-1||index===page
  ? {...p,lab:{id:exercise,solution:index===page}}:p)};
}

