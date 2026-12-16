import type {Report} from "./vision"
import {respond} from "./chat"
import "./assistant.css"
import {useRef,useState,type ComponentType} from "react"
import {audit,patchDeck,addVisual} from "./agent"
import type {Deck,Page} from "./deck"

export default function Assistant({deck,revision,at,go,apply,Surface,selected}:{selected:number;deck:Deck;revision?:number;at:number;go:(n:number)=>void;apply:(d:Deck,n:number)=>void;Surface:ComponentType<{page:Page;play?:boolean}>}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [request,ask]=useState("")
 const [style,prefer]=useState("")
 const [raw,set]=useState("")
 const [msg,status]=useState("")
 const [draft,preview]=useState<{base:Deck;deck:Deck;pages:number[]}>()
 const [index,select]=useState(0)
 const [opened,open]=useState(false)
 const active=draft?.base===deck?draft:undefined
 const issues=opened?audit(active?.deck??deck):[]
 const n=active?.pages[index]??at
 const [messages,log]=useState<string[]>([])
 const [busy,wait]=useState(false)
 const latest=useRef(deck)
 latest.current=deck
 const [reports,report]=useState<Report[]>([])
 const [access,setAccess]=useState("")
 const [cloud,config]=useState(false)
 const [ai,ready]=useState("")
 async function detect(){
  ready((await (await import("./vision")).available())||"unavailable")
  config(await fetch("/challenges/slides/agent/chat").then(r=>r.json()).then(v=>!!v.cloud).catch(()=>false))
 }
 const [progress,update]=useState("")
 const [original,compare]=useState(false)
 const job=useRef<AbortController|null>(null)
 async function scan(all:boolean){
  if(busy)return
  const controller=new AbortController()
  job.current=controller
  wait(true);status("");preview(undefined);report([]);compare(false);update("Chuẩn bị ảnh…")
  try{
   const {inspect}=await import("./vision")
   const result=await inspect(deck,all?deck.pages.map((_,k)=>k):[at],Surface,controller.signal,update,access)
   if(latest.current!==deck)throw Error("Bài đã đổi, hãy quét lại.")
   const edits=result.reports.filter(r=>r.changed)
   report(result.reports)
   select(Math.max(0,result.reports.findIndex(r=>r.changed)))
   preview({base:deck,deck:result.deck,pages:result.reports.map(r=>r.n)})
   log(m=>[...m,all?"Đánh giá toàn bài":"Đánh giá trang này",edits.length+" trang có đề xuất. "+result.reports.filter(r=>r.remaining.length).length+" trang cần xem lại. Điểm bố cục dựa trên độ tương phản, lề, chữ tràn và chồng lấn."])
  }catch(e){status(controller.signal.aborted?"Đã dừng":String(e))}
  finally{wait(false);update("");job.current=null}
 }
 async function send(text:string){
  if(!text.trim()||busy)return
  if(/bố cục|thẩm mỹ|làm đẹp|thiết kế lại/i.test(text)){ask("");return scan(/toàn|tất cả|cả bài/i.test(text))}
  wait(true);ask("");status("");preview(undefined);report([]);compare(false)
  log(m=>[...m,text])
  try{
   const result=await respond(deck,at,text.trim(),messages.join(" "),style,selected,access)
   if(latest.current!==deck)throw Error("Bài vừa thay đổi. Gửi lại yêu cầu để dùng bản mới.")
   if(result.deck!==deck)apply(result.deck,result.n)
   log(m=>[...m,result.message])
  }catch(e){log(m=>[...m,e instanceof Error?e.message:"Chưa thể hoàn thành yêu cầu."])}
  finally{wait(false)}
 }
 function review(){
  report([]);compare(false)
  try{
   const proposal=JSON.parse(raw)
   if(revision===undefined||proposal.revision!==revision||location.hash!=="#shared="+proposal.slug)throw Error("Cần mở đúng bài chung và phiên bản đã lưu khi Agent đọc bài.")
   if(!Array.isArray(proposal.edits)||!proposal.edits.length||proposal.edits.length>100)throw Error("Cần từ 1 đến 100 thay đổi.")
   let next=deck
   const pages=new Set<number>()
   for(const e of proposal.edits){
    if(e.add){next=addVisual(next,e.add);pages.add(e.add.page-1);continue}
    if(!Number.isInteger(e.page)||!Number.isInteger(e.item))throw Error("Sai số trang hoặc thành phần")
    next=patchDeck(next,e.page,e.item,e.patch)
    pages.add(e.page-1)
   }
   select(0);preview({base:deck,deck:next,pages:[...pages]});status(proposal.edits.length+" thay đổi đang chờ duyệt")
  }catch(e){preview(undefined);status(e instanceof SyntaxError?"Dán JSON từ edit_element.":String(e))}
 }
 return <>
 <button onClick={()=>{prefer(localStorage.getItem("studio-style")||"");void detect();open(true);dialog.current?.showModal()}}>✦ Agent</button>
 <dialog className="slide-chat" ref={dialog} aria-label="Slide Agent" onClose={()=>{job.current?.abort();open(false)}} style={{margin:"0 0 0 auto",height:"100dvh",maxHeight:"100dvh",width:480,maxWidth:"96vw",padding:24,border:0,color:"#182947",background:"#f6f8fd",overflowY:"auto",whiteSpace:"normal"}} onKeyDown={e=>e.stopPropagation()}>
 {opened&&<>
 <button style={{float:"right"}} onClick={()=>dialog.current?.close()}>Đóng ×</button>
 <h2>✦ Slide Agent</h2>
 <small>Trang {n+1} / {deck.pages.length} · {issues.length} cảnh báo · {deck.pages.filter(p=>p.lab&&!p.lab.solution).length} nhiệm vụ</small>
 <Surface key={n} page={(original?deck:active?.deck??deck).pages[n]} play={false}/>
 <small>{access?"AI đám mây":ai==="available"?"AI thị giác Chrome + đo ảnh":"Đo ảnh trên thiết bị"}</small>
 {ai==="downloadable"&&<button onClick={async()=>{try{await (await import("./vision")).enableAI();await detect()}catch{ready("unavailable")}}}>Tải AI thị giác Chrome</button>}
 {cloud&&<details><summary>Kết nối AI đám mây</summary><p>Khi nhập mã, ảnh trang được gửi đến OpenAI lúc quét. Chat gửi nội dung trang. Có thể phát sinh phí API.</p><input type="password" placeholder="Mã truy cập" value={access} onChange={e=>setAccess(e.target.value)}/></details>}
 <div className="sc-actions">
 <button disabled={busy} onClick={()=>scan(false)}>Sửa bố cục trang này</button>
 <button disabled={busy} className="ss-primary" onClick={()=>scan(true)}>Đánh giá toàn bài</button>
 </div>
 {msg&&<small>{msg}</small>}
 {progress&&<p role="status">{progress} <button onClick={()=>job.current?.abort()}>Dừng</button></p>}
 {active&&reports.length>0&&<section className="sc-audit">
 <div>{reports.map((r,k)=><button key={r.n} aria-pressed={k===index} onClick={()=>{select(k);compare(false)}}>{r.n+1}{r.changed?" ✓":r.remaining.length?" !":""}</button>)}</div>
 <b>{reports[index].mode} · {reports[index].before} → {reports[index].after}/100</b>
 <p>{reports[index].notes.join(" · ")||"Không phát hiện lỗi bố cục"}</p>
 {reports[index].changed&&<button onClick={()=>compare(!original)}>{original?"Xem đề xuất":"Xem bản gốc"}</button>}
 {reports.some(r=>r.changed)&&<button className="ss-primary" onClick={()=>{apply(active.deck,n);preview(undefined);report([]);compare(false);dialog.current?.close()}}>Áp dụng {reports.filter(r=>r.changed).length} trang</button>}
 </section>}
 <div className="sc-log" aria-live="polite" ref={el=>{if(el)el.scrollTop=el.scrollHeight}}>
 {!messages.length&&<p>Muốn chỉnh điều gì trên trang này? Mình sẽ kiểm tra và áp dụng vào bản nháp. Bạn có thể hoàn tác trước khi lưu.</p>}
 {messages.map((v,k)=><p key={k}>{v}</p>)}
 {busy&&<p>Đang xử lý và kiểm tra…</p>}
 </div>
 <div className="sc-quick">{["Kiểm tra và tự sửa toàn bài","Thêm Smart Motor VEX IQ 3D","Thêm Motor VEX GO 3D","Thêm vector quạt điện"].map(t=><button key={t} disabled={busy} onClick={()=>send(t)}>{t}</button>)}</div>
 <form onSubmit={e=>{e.preventDefault();void send(request)}}>
 <textarea maxLength={600} rows={3} placeholder="Ví dụ: Đổi tiêu đề thành Năng lượng gió" value={request} onChange={e=>ask(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send(request)}}}/>
 <button className="ss-primary" disabled={!request.trim()||busy}>Gửi ↑</button>
 </form>
 {issues.map((i,k)=><button key={k} onClick={()=>{go(i.page-1);dialog.current?.close()}}>Trang {i.page} · {i.message}</button>)}
 <details><summary>Phong cách và đề xuất MCP</summary>
 <input style={{width:"100%"}} placeholder="Phong cách dùng lại trên máy này" value={style} onChange={e=>{prefer(e.target.value);localStorage.setItem("studio-style",e.target.value)}}/>
 {active&&active.pages.map((v,k)=><button key={v} onClick={()=>select(k)}>Trang {v+1}</button>)}
 <input type="file" accept=".json" aria-label="Nhập đề xuất" onChange={async e=>{
   const f=e.target.files?.[0]
   if(!f)return
   if(f.size>4000000){status("Tệp vượt 4 MB");return}
   set(await f.text());preview(undefined);status("")
 }}/>
 <textarea style={{width:"100%",minHeight:100,padding:10}} placeholder="Dán JSON do edit_element trả về" value={raw} onChange={e=>{set(e.target.value);preview(undefined);status("")}}/>
 <p role="status">{msg}</p>
 <button onClick={review}>Xem trước</button>
 {active&&!reports.length&&<button className="ss-primary" onClick={()=>{apply(active.deck,n);preview(undefined);set("");status("");dialog.current?.close()}}>Áp dụng vào bản nháp</button>}
 <p>Có thể hoàn tác trước khi lưu bản chung.</p>
 </details></>}
 </dialog></>
}
