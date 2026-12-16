"use client";
import {useEffect,useState} from "react";
import {isStudioEditor,studioDb as db} from "./studio-auth";
import type {Deck} from "./deck";
import {lessonSearchKey} from "./lesson-search";
import type {Collaboration} from "./shared";
import {newInfo,type Info} from "./storage";

const table="robotics_slide_drafts";
const validId=(id:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
export async function copyToCloud(deck:Deck){
 const id=crypto.randomUUID();
 const {error}=await db().from(table).insert({id,deck});
 if(error)throw Error("Chưa tải được bản nháp lên kho. Kiểm tra kết nối và quyền truy cập.");
 return id;
}

export function useDraftAccount(enabled=true){
 const [signed,S]=useState(false);
 const [ready,A]=useState(false);
 const [problem,P]=useState("");
 const [busy,B]=useState(false);
 useEffect(()=>{
  if(!enabled){A(true);return;}
  try{
   const {data:{subscription}}=db().auth.onAuthStateChange((_,session)=>{S(isStudioEditor(session?.user));A(true);});
   return ()=>subscription.unsubscribe();
  }catch{P("Chưa cấu hình kho bản nháp.");A(true);}
 },[enabled]);
 async function signIn(username:string,password:string){
  B(true);P("");
  try{
   const response=await fetch("/challenges/slides/auth",{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username,password}),cache:"no-store"
   });
   if(!response.ok){
    P(response.status===429?"Thử lại sau ít phút.":response.status===503?"Kho Slide Studio chưa được cấu hình.":"Tên đăng nhập hoặc mật khẩu không đúng.");
    return;
   }
   const tokens=await response.json();
   const {data,error}=await db().auth.setSession(tokens);
   if(error||!isStudioEditor(data.user??undefined))P("Không mở được phiên Slide Studio.");
  }catch{P("Không kết nối được kho bản nháp.");}finally{B(false);}
 }
 async function signOut(){
  P("");
  try{const {error}=await db().auth.signOut({scope:"local"});if(error)P("Chưa đăng xuất được.");}
  catch{P("Chưa đăng xuất được.");}
 }
 return {signed,ready,problem,busy,signIn,signOut};
}

type Account=ReturnType<typeof useDraftAccount>;
type Row={id:string;title:string;revision:number;updated_at:string};
type Full={id:string;deck:Deck;revision:number};
type StudioProps={initial:Deck;info:Info;shared?:Collaboration};
export function DraftAccount({account:a}:{account:Account}){
 return <div className="sh-row sh-account">{a.signed
  ? <><small>Kho riêng đã kết nối</small><button type="button" onClick={a.signOut}>Đăng xuất máy này</button></>
  : <form onSubmit={e=>{
   e.preventDefault();const f=new FormData(e.currentTarget);const password=String(f.get("password")||"");e.currentTarget.elements.namedItem("password") instanceof HTMLInputElement && ((e.currentTarget.elements.namedItem("password") as HTMLInputElement).value="");
   void a.signIn(String(f.get("username")||"").trim(),password);
  }}><label>Tên đăng nhập <input name="username" autoComplete="username" required /></label>
   <label>Mật khẩu <input name="password" type="password" autoComplete="current-password" required /></label>
   <button disabled={a.busy}>{a.busy?"Đang đăng nhập...":"Đăng nhập"}</button></form>}
  {a.problem&&<small role="alert">{a.problem}</small>}</div>;
}
export function CloudDraftList({signed,query,sort}:{signed:boolean;query:string;sort:boolean}){
 const [rows,R]=useState<Row[]>([]),[msg,M]=useState("");
 useEffect(()=>{
  if(!signed){R([]);M("");return;}
  let live=true;
  async function refresh(){
   try{
    const {data,error}=await db().from(table).select("id,title:deck->>title,revision,updated_at").order("updated_at",{ascending:false});
    if(error)throw error;
    if(live){R((data??[]) as unknown as Row[]);M("");}
   }catch{if(live)M("Chưa tải được kho bản nháp. Bài trên máy vẫn dùng được.");}
  }
  void refresh();window.addEventListener("focus",refresh);
  const interval=window.setInterval(()=>{if(!document.hidden)void refresh();},15000);
  return ()=>{live=false;clearInterval(interval);window.removeEventListener("focus",refresh);};
 },[signed]);
 if(!signed)return null;
 const found=rows.filter(r=>lessonSearchKey(r.title).includes(lessonSearchKey(query)));
 if(sort)found.sort((a,b)=>a.title.localeCompare(b.title,"vi"));
 return <section className="sh-source-group private" aria-labelledby="studio-private-drafts">
  <div className="sh-source-heading"><h3 id="studio-private-drafts">Kho riêng</h3><small className="sh-meta">Bản nháp đồng bộ giữa các máy · {found.length} bài</small></div>
  {msg&&<small role="status">{msg}</small>}
  {!found.length&&!msg&&<p className="sh-meta">{query?"Không có bản nháp khớp từ khóa.":"Tạo slide mới để bắt đầu lưu bản nháp vào kho."}</p>}
  <div className="sh-source-grid">{found.map(r=><a key={r.id} className="sh-source-card" href={"#draft="+r.id}>
   <span className="sh-source-icon" aria-hidden="true">NH</span><span><b>{r.title}</b><small>Bản nháp · v{r.revision} · {new Date(r.updated_at).toLocaleDateString("vi-VN")}</small></span>
  </a>)}</div>
 </section>;
}

export function CloudDraft({id,signed,Studio}:{id:string;signed:boolean;Studio:React.ComponentType<StudioProps>}){
 const [row,R]=useState<Full|null>(null),[msg,M]=useState("");
 useEffect(()=>{
  R(null);M("");
  if(!signed||!validId(id))return;
  let live=true;
  void (async()=>{
   try{
    const {data,error}=await db().from(table).select("id,deck,revision").eq("id",id).maybeSingle();
    if(error||!data)throw Error();
    if(live)R(data as Full);
   }catch{if(live)M("Không mở được bản nháp trong tài khoản này.");}
  })();
  return ()=>{live=false;};
 },[id,signed]);
 if(!signed)return <p>Đăng nhập cùng tài khoản kho Slide Studio để mở bản nháp này. <a href="#">Về Bài trình chiếu</a></p>;
 if(!validId(id)||!row)return <p role="status">{!validId(id)?"Liên kết bản nháp không hợp lệ.":msg||"Đang mở bản nháp."} <a href="#">Về Bài trình chiếu</a></p>;
 return <>{msg&&<p role="alert">{msg}</p>}
  <Studio key={row.id} initial={row.deck} info={newInfo("",row.id)} shared={{
   version:row.revision-1,draft:true,dirty:()=>{},
   save:async deck=>{
    const {data,error}=await db().from(table).update({deck,revision:row.revision+1,updated_at:new Date().toISOString()})
     .eq("id",row.id).eq("revision",row.revision).select("id,deck,revision").maybeSingle();
    if(error){M("Chưa lưu được. Kiểm tra mạng hoặc dung lượng bài.");return false;}
    if(!data){M("Máy khác đã lưu phiên bản mới. Bản đang sửa chưa bị ghi đè: hãy xuất bản đang sửa trước khi mở lại.");return false;}
    R({id:row.id,revision:(data as Full).revision,deck});M("");return true;
   }
  }}/></>;
}
