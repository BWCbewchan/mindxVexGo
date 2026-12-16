import type {Deck,Item} from "./deck"
import {font} from "./deck"
import {audit,patchDeck} from "./agent"
import {vectors,vectorImage} from "./vectors"
import {hidden,locked} from "./groups"

const norm=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replaceAll("đ","d").replace(/[^a-z0-9]+/g," ").trim()
type Asset=[string,string,string]
let assets:Promise<Asset[]>|undefined
async function visual(q:string):Promise<Item>{
 const box={x:0,y:0,w:260,h:195}
 if(!/vex|3d|motor|dong co|bumper|brain/.test(q)){
  const v=vectors.filter(v=>q.includes(norm(v.name))).sort((a,b)=>b.name.length-a.name.length)[0]
  if(v)return {...box,h:130,vector:v.name,name:v.name,image:vectorImage(v.name,"#501CBC")}
 }
 const kit=/\bgo\b/.test(q)?"VEX GO":"VEX IQ"
 const all:Asset[]=await (assets??=fetch("/slide-kit/index.json").then(r=>r.json()))
 const term=q.replace("dong co","motor").replace("bo nao","brain").replace("cam bien mat","eye sensor").replace("banh xe","wheel").replace("nut nhan","bumper")
 const choices=all.filter(a=>a[0]===kit).map(a=>{
  const [name,id]=a[1].split(" · ").map(norm)
  const has=(v:string)=>(" "+term+" ").includes(" "+v+" ")
  return {a,score:has(id)?1000:has(name)?100+name.length:name.split(" ").filter(has).length*10-name.split(" ").length}
 }).sort((a,b)=>b.score-a.score)
 if(!(choices[0]?.score>0)||choices[0].score===choices[1]?.score)throw Error("Hãy ghi rõ tên hoặc mã linh kiện. Ví dụ: thêm Smart Motor VEX IQ.")
 const a=choices[0].a,img=new Image()
 img.src=a[2];await img.decode()
 const canvas=document.createElement("canvas")
 canvas.width=img.width;canvas.height=img.height
 canvas.getContext("2d")!.drawImage(img,0,0)
 return {...box,h:260*img.height/img.width,name:kit+" · "+a[1],cad:(kit==="VEX GO"?"go-":"")+a[2].split("/").at(-2),image:canvas.toDataURL()}
}
function position(items:Item[],item:Item){
 const objects=items.filter(i=>!hidden(i)&&(i.text||i.image||i.countdown)&&i.w*i.h<700000)
 for(const scale of item.image?[1,.8,.6,.45]:[1]){
  const w=item.w*scale,h=item.h*scale
  for(let y=125;y+h<658;y+=12)for(let x=1240-w;x>=32;x-=12){
   if(objects.every(i=>x+w+8<i.x||y+h+8<i.y||x>i.x+i.w+8||y>i.y+i.h+8))return {...item,x,y,w,h}
  }
 }
 return null
}
export function fit(i:Item){
 const el=document.createElement("div")
 Object.assign(el.style,{position:"fixed",visibility:"hidden",width:i.w+"px",fontFamily:font(i),fontWeight:i.bold?"700":"400",lineHeight:"1.12",whiteSpace:"pre-wrap",overflowWrap:"anywhere"})
 el.textContent=i.text||""
 document.body.append(el)
 try{
  let size=i.size||24
  for(;;){
   el.style.fontSize=size+"px"
   if(el.scrollHeight<=i.h+2&&el.scrollWidth<=i.w+2)return size
   if(size<=16)return 0
   size--
  }
 }finally{el.remove()}
}
export async function respond(deck:Deck,at:number,request:string,history:string,style:string,selected:number,access=""){
 const q=norm(request),match=q.match(/(?:trang|slide) (\d+)/)
 const n=match?Number(match[1])-1:at,p=deck.pages[n]
 if(!p)throw Error("Trang này chưa có trong bài.")
 const title=p.items.map((i,k)=>({i,k})).filter(({i})=>i.text&&!hidden(i)).sort((a,b)=>(b.i.size||24)-(a.i.size||24))[0]?.k
 const question=/^(hoi|tai sao|vi sao|giai thich|cho biet|tom tat|goi y|khi nao|lam sao)/.test(q)||request.endsWith("?")
 if(question&&!q.startsWith("goi y")){
  const words=[...new Set(q.split(" ").filter(w=>w.length>2&&!"tai sao cho biet trang slide nao giai thich".split(" ").includes(w)))]
  const hits=deck.pages.flatMap((v,k)=>{
   if(match&&k!==n)return []
   const lines=v.items.filter(i=>i.text&&!hidden(i)).map(i=>i.text!)
   return lines.map((line,j)=>{
    const snippet=lines.slice(j,j+2).join(" — ")
    const corpus=v.lab&&!v.lab.solution?lines.join(" "):snippet
    const score=words.reduce((s,w)=>s+((" "+norm(corpus)+" ").includes(" "+w+" ")?1:0),0)
    return {score:score*10+(v.lab&&!v.lab.solution?2:0)+(k===n?1:0),snippet,k}
   })
  }).filter(x=>x.score>=10).sort((a,b)=>b.score-a.score)
  const hit=hits[0]
  if(hit){
   const lines=deck.pages[hit.k].items.filter(i=>i.text&&!hidden(i)).map(i=>i.text!)
   const evidence=deck.pages[hit.k].lab&&!deck.pages[hit.k].lab?.solution?lines.slice(5,-1).join(" · "):hit.snippet
   return {deck,n,message:"Theo trang "+(hit.k+1)+" · "+evidence}
  }
  return {deck,n,message:"Chưa tìm thấy thông tin phù hợp trong bài. Hãy ghi rõ tên thiết bị hoặc nhiệm vụ."}
 }
 const summary=(d:Deck)=>{
  const all=d.pages.flatMap(v=>v.items.filter(i=>!hidden(i)))
  return d.pages.length+" trang · "+all.filter(i=>i.cad).length+" mô hình 3D · "+all.filter(i=>i.vector).length+" vector · "+all.filter(i=>i.image&&!i.vector&&!i.cad&&!i.video&&!i.youtube).length+" ảnh · "+all.filter(i=>i.video||i.youtube).length+" video · "+audit(d).length+" cảnh báo cấu trúc."
 }
 await document.fonts.ready
 if(/^(kiem tra|ra soat|tu sua|sua loi|thong ke|check)/.test(q)){
  const fix=/sua|khac phuc/.test(q),pages=[...deck.pages],bad:number[]=[],changed:number[]=[]
  pages.forEach((page,k)=>{
   if(match&&k!==n)return
   const items=page.items.map(i=>{
    if(hidden(i)||!i.text)return i
    const size=fit(i)
    if(size===(i.size||24))return i
    if(!fix||!size||locked(i)){bad.push(k+1);return i}
    changed.push(k+1);return {...i,size}
   })
   if(changed.includes(k+1))pages[k]={...page,items}
  })
  return {deck:changed.length?{...deck,pages}:deck,n:changed[0]?changed[0]-1:n,message:summary(deck)+" Đã chỉnh "+changed.length+" khung chữ. "+(bad.length?"Cần xem trang "+[...new Set(bad)].join(", "):"Không còn chữ tràn khung trong phạm vi kiểm tra.")}
 }
 let next=deck,reply="",target=n
 const withItems=(items:Item[])=>({...deck,pages:deck.pages.map((v,k)=>k===n?{...v,items}:v)})
 if(/^(them|chen|bo|thay|gan|hay them) /.test(q)&&/vex|3d|dong co|motor|vector|minh hoa|linh kien|quat dien/.test(q)){
  const item=await visual(q)
  const old=n===at?p.items[selected]:undefined
  if(q.startsWith("thay ")&&old?.image&&!locked(old)){
   const s=Math.min(old.w/item.w,old.h/item.h)
   next=withItems(p.items.map((i,k)=>k!==selected?i:{...item,groups:i.groups,bundle:i.bundle,w:item.w*s,h:item.h*s,x:i.x+(i.w-item.w*s)/2,y:i.y+(i.h-item.h*s)/2}))
  }else if(p.items[0]?.name==="studio-illustration"&&p.items.length===5&&!p.items.some(locked)){
   const pair=[p.items[4],item]
   next=withItems([p.items[0],p.items[1],{...p.items[2],text:"Quan sát và so sánh"},...pair.flatMap((v,j)=>{
    const scale=Math.min(470/v.w,325/v.h)
    const center=345+590*j
    return [
     {x:center-276,y:211,w:552,h:464,round:true,fill:"#FFFFFF"},
     {...v,x:center-v.w*scale/2,y:402-v.h*scale/2,w:v.w*scale,h:v.h*scale},
     {x:center-256,y:580,w:512,h:82,text:v.name||v.cad,color:"#152B51",bold:true,size:23,align:"center",middle:true}
    ]
   })])
  }else{
   const slot=position(p.items,item)
   if(slot)next=withItems([...p.items,slot])
   else{
    target=n+1+(p.lab&&!p.lab.solution&&deck.pages[n+1]?.lab?.solution?1:0)
    const pages=[...deck.pages]
    const scale=Math.min(540/item.w,430/item.h)
    const label=item.name||"Minh họa"
    pages.splice(target,0,{bg:"#F5F7FC",items:[
     {name:"studio-illustration",x:0,y:0,w:16,h:720,fill:"#511BBE"},
     {x:65,y:46,w:1100,h:48,text:item.cad?"KHÁM PHÁ THIẾT BỊ":"MINH HỌA",color:"#511BBE",bold:true,size:23},
     {x:65,y:112,w:1140,h:95,text:label,color:"#13294B",size:36,bold:true},
     {x:65,y:216,w:1140,h:465,round:true,fill:"#FFFFFF"},
     {...item,x:(1280-item.w*scale)/2,y:448-item.h*scale/2,w:item.w*scale,h:item.h*scale}
    ]})
    next={...deck,pages:pages.map((v,k)=>({...v,items:v.items.map(i=>i.y>630&&i.text&&/^\d+\s*\/\s*\d+$/.test(i.text)&&!locked(i)?{...i,text:String(k+1).padStart(2,"0")+" / "+pages.length}:i)}))}
    reply="Trang đã kín. Đã tạo trang minh họa. "
   }
  }
  reply+="Đã chèn "+item.name
 }else{
  const outline=p.items.map((i,k)=>hidden(i)?"":i.text?(k+1)+(k===title?" (tiêu đề)":"")+": "+i.text:i.name||i.cad||"").filter(Boolean).join("\n")
  const explicit=request.match(/(?:thành|bằng)\s+(.+)$/i)?.[1]
  const r=explicit?undefined:await fetch("/challenges/slides/agent/chat",{method:"POST",headers:{"Content-Type":"application/json","x-slide-access":access},body:JSON.stringify({request,history:history.slice(-300),outline:outline.slice(0,1800),style})})
  if(r&&!r.ok)throw Error(r.status===429?"AI đang bận, thử lại sau.":"Chat tự do chưa kết nối AI. Bạn vẫn có thể kiểm tra bố cục, chèn 3D hoặc gõ “Đổi tiêu đề thành …”.")
  const plan=r?await r.json():{action:"edit",item:(title??0)+1,text:explicit}
  if(typeof plan.text!=="string"||!plan.text.trim())throw Error("Hãy mô tả cụ thể hơn.")
  if(question)return {deck,n,message:plan.text}
  if(!/^(doi|sua|viet|chinh|rut|thay|them|chen|lam|hay|toi uu|cap nhat|tao) /.test(q))return {deck,n,message:plan.text}
  if(plan.action==="add"&&/^them |^chen /.test(q)){
   const slot=position(p.items,{text:plan.text,x:0,y:0,w:420,h:96,color:"#182947",size:26})
   if(!slot||!fit(slot))throw Error("Không đủ chỗ cho khung chữ mới.")
   next=withItems([...p.items,{...slot,size:fit(slot)}])
  }else if(plan.action==="edit"||explicit){
   const id=q.includes("tieu de")?title:n===at&&selected>=0&&p.items[selected]?.text?selected:plan.item-1
   const old=p.items[id]
   if(!old?.text||hidden(old)||locked(old))throw Error("Chọn khung chữ cần sửa hoặc ghi rõ tiêu đề.")
   const text=explicit||plan.text
   if(!explicit){
    const tokens=(s:string)=>s.match(/\d+(?:[.,]\d+)?|\b(?:READY|RUN|STOP|Bumper|Motor|Brain|Touch LED)\b/gi)?.map(t=>t.toLowerCase()).sort().join("|")||""
    if(tokens(old.text)!==tokens(text))throw Error("Đề xuất làm thay đổi thông số hoặc thiết bị. Mình đã giữ nguyên nội dung.")
   }
   const size=fit({...old,text})
   if(!size)throw Error("Nội dung quá dài. Hãy yêu cầu rút gọn thêm.")
   next=patchDeck(deck,n+1,id+1,{text,size})
  }else return {deck,n,message:plan.text}
  reply="Đã cập nhật nội dung"
 }
 if(audit(next).length>audit(deck).length)throw Error("Thay đổi gây thêm cảnh báo, đã giữ nguyên bài.")
 return {deck:next,n:target,message:reply+" ở trang "+(target+1)+". "+summary(next)}
}
