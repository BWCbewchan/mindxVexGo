import {useState,useEffect,useRef} from 'react'
import {get,set} from 'idb-keyval'
import type {Deck} from './deck'
import {packageFile} from './cloud'
import {newInfo,save,type Info} from './storage'
type Row={slug:string;title:string;folder:string;ticket:string;pages:number;revision:number}
type Version={revision:number;content:Deck|null}
export type Collaboration={save:(deck:Deck)=>Promise<boolean>;dirty:(flag:boolean)=>void;version:number;draft?:boolean;live?:boolean}
import {isPublicLesson,publicCoeditSlug,publicLessonFilter,studioFetch} from "./studio-auth"
import {lessonSearchKey} from "./lesson-search"
async function base(r:Row,legacyRead:boolean){
 const key='shared-slide:'+r.ticket
 const file=await get<File>(key) || await packageFile(r.ticket,legacyRead)
 const {default:Zip}=await import('jszip')
 const zip=await Zip.loadAsync(file)
 const deck:Deck=JSON.parse(await zip.file('lesson.json')!.async('string')).deck
 void set(key,file).catch(()=>{})
 return deck
}
function transform(deck:Deck,images:string[],encode:boolean):Deck{
 return {...deck,pages:deck.pages.map(p=>({...p,items:p.items.map(i=>{
 const index=typeof i.image==='string'?images.indexOf(i.image):-1
 if(encode)return index<0?i:{...i,image:'@'+index}
 const image=i.image?.startsWith('@')?images[Number(i.image.slice(1))]:i.image
 if(image&&!/^data:image\/(png|jpeg|webp|svg\+xml|gif);/i.test(image)&&!/^\/(slide-kit|slides|assembly|mindx)\/[a-z0-9_.\-/]+$/i.test(image))throw Error("Ảnh này không được hỗ trợ trong bài chung.")
 if(i.fill&&!/^#[0-9a-f]{3,8}$/i.test(i.fill))throw Error()
 return {...i,image}
 })}))}
}
export default function Shared({Studio,query="",sort=false,legacyRead=false}:{Studio:React.ComponentType<{initial:Deck;info:Info;shared?:Collaboration}>;query?:string;sort?:boolean;legacyRead?:boolean}){
 const [rows,R]=useState<Row[]>([]),[msg,M]=useState('Đang tải danh sách…'),[lesson,L]=useState<Deck>(),[revision,V]=useState(0)
 const [info]=useState(()=>newInfo(''))
 const images=useRef<string[]>([]),dirty=useRef(false),version=useRef(-1)
 const requested=location.hash.startsWith('#shared=')?location.hash.slice(8):''
 const target=legacyRead&&!isPublicLesson(requested)?'':requested
 const api=(resource:string,data?:unknown)=>studioFetch(resource,data,legacyRead)
 useEffect(()=>{
 let live=true,timer:number|undefined
 async function load(){
 const list:Row[]=await api('robotics_slide_catalog?select=*&order=slug'+(legacyRead?'&slug='+publicLessonFilter:''))
 if(!live)return
 R(list);M('')
 if(!target)return
 const row=list.find(r=>target===r.slug)
 if(!row)throw Error()
 M('Đang mở bài…')
 const [original,v]:[Deck,Version]=await Promise.all([base(row,legacyRead),api('rpc/robotics_slide_current',{target})])
 if(!live)return
 images.current=original.pages.flatMap(p=>p.items.map(i=>i.image||'').filter(Boolean))
 function apply(v:Version){
 const deck=v.content?transform(v.content,images.current,false):original
 version.current=v.revision;V(v.revision);L(deck);M('')
 }
 apply(v)
 timer=window.setInterval(async()=>{
 if(document.hidden||dirty.current)return
 try{
 const [row]=await api('robotics_slide_catalog?select=revision,ticket&slug=eq.'+encodeURIComponent(target))
 if(row.ticket!==list.find(r=>r.slug===target)?.ticket){if(live&&!dirty.current)location.reload();return}
 if(row.revision>version.current){
 const latest:Version=await api('rpc/robotics_slide_current',{target})
 if(live&&!dirty.current&&latest.revision>version.current)apply(latest)
 }
 }catch{}
 },target===publicCoeditSlug?4000:8000)
 }
 load().catch(()=>{if(live)M('Chưa tải được bài dùng chung. Hãy tải lại trang.')})
 return ()=>{live=false;clearInterval(timer)}
 },[target,legacyRead])
 if(lesson)return <>{msg&&<div className="sh-alert" role="alert">{msg} <button onClick={()=>location.reload()}>Mở lại bản chung</button></div>}<Studio key={info.id} initial={lesson} info={info} shared={legacyRead&&target!==publicCoeditSlug?undefined:{version:revision,live:target===publicCoeditSlug,dirty:flag=>dirty.current=flag,save:async deck=>{
 const draft=transform(deck,images.current,true)
 transform(draft,images.current,false)
 if(!await api('rpc/robotics_slide_commit',{target,expected:revision,draft})){
 const copy={...deck,title:deck.title+" (bản của bạn)"}
 await save(newInfo(""),copy)
 M("Có người vừa lưu phiên bản khác. Bản bạn sửa đã được giữ trên máy; chưa ghi đè bản chung.")
 return false
 }
 version.current=revision+1;V(revision+1);M("");return true
 }}}/></>
 const shown=rows.filter(r=>lessonSearchKey(r.title+" "+r.folder).includes(lessonSearchKey(query)));
 if(sort)shown.sort((a,b)=>a.title.localeCompare(b.title,"vi"));
 return <section className="sh-source-group collab" aria-labelledby="studio-shared-decks">
  <div className="sh-source-heading"><h3 id="studio-shared-decks">Bài dùng chung</h3><small className="sh-meta">{"Giáo trình xem và làm việc chung"} · {shown.length} bài</small></div>
  {msg&&<small role="status">{msg}</small>}
  {!msg&&!shown.length&&<p className="sh-meta">{query?"Không tìm thấy bài dùng chung khớp từ khóa.":"Chưa có bài dùng chung."}</p>}
  <div className="sh-source-grid">{shown.map(r=><a className="sh-source-card" key={r.slug} href={'#shared='+r.slug}>
   <span className="sh-source-icon" aria-hidden="true">BG</span><span><b>{r.title}</b><small>{r.folder} · {r.pages} trang{r.slug===publicCoeditSlug?" · Cùng chỉnh sửa":""}</small></span>
  </a>)}</div>
 </section>
}
