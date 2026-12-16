import {useState} from 'react'
import {get,set,del} from 'idb-keyval'
import {catalog,newInfo,save,uid,type Folder} from './storage'
import type {Deck} from './deck'
type FileEntry={id:string;name:string}
export type ClassFolder=Folder&{files?:FileEntry[]}
const fileKey=(id:string)=>'material:'+id
async function attach(folder:ClassFolder,files:File[]){
 const entries=[...(folder.files||[])]
 for(const f of files){
 if(!/\.(docx|json)$/i.test(f.name)||f.size>25000000)throw Error('Chọn DOCX hoặc JSON dưới 25 MB.')
 const id=uid();await set(fileKey(id),f,catalog());entries.push({id,name:f.name})
 }
 return {...folder,files:entries}
}
export async function importLesson(file:File){
 const {default:Zip}=await import('jszip')
 const z=await Zip.loadAsync(file)
 const d=JSON.parse(await z.file('lesson.json')!.async('string')) as {folder:string;deck:Deck}
 if(!d.folder||!d.deck?.pages?.length)throw Error()
 for(const p of d.deck.pages){
 if(!Array.isArray(p.items)||!/^#[a-f0-9]{6}$/i.test(p.bg))throw Error()
 for(const i of p.items){
 if(i.image&&!(typeof i.image==="string"&&/^data:image\/(png|jpeg|svg\+xml);base64,[a-zA-Z0-9+/=]+$/.test(i.image)))throw Error()
 if(i.image?.startsWith("data:image/svg+xml;")){
   const encoded=i.image.slice(i.image.indexOf(",")+1), decoded=new TextDecoder().decode(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)));
   if(decoded.length>150000||/<!DOCTYPE|<\?(?:xml-stylesheet)|<(?:script|foreignObject|iframe|object|embed|image|use)\b|\son[a-z]+\s*=|(?:xlink:)?href\s*=/i.test(decoded))throw Error()
 }
 if(i.source||i.youtube||(i.video&&!(typeof i.video==="string"&&(["/slides/semib01.mp4","/slides/wind-energy.mp4","/slides/fan-vi.mp4","/slides/brooklyn.mp4"].includes(i.video)||/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[a-zA-Z0-9_./%()~-]+\.webm$/.test(i.video))))||i.fill&&!/^#[a-f0-9]{6}$/i.test(i.fill))throw Error()
 }
 }
 const folders=(await get<ClassFolder[]>('folders',catalog()))||[]
 const folder=folders.find(f=>f.name===d.folder)||{id:uid(),name:d.folder}
 const files=await Promise.all(Object.keys(z.files).filter(f=>/^files\/[^/]+\.(docx|json)$/i.test(f)).map(async f=>new File([await z.files[f].async('blob')],f.slice(6))))
 const next=await attach(folder,files)
 const info=newInfo(next.id)
 await set('folders',[...folders.filter(f=>f.id!==next.id),next],catalog())
 await save(info,d.deck)
 return info.id
}
export function Materials({folder,update}:{folder:ClassFolder;update:(f:ClassFolder)=>Promise<void>}){
 const [reading,R]=useState<string[]>([]),[query,Q]=useState('')
 async function open(entry:FileEntry,download=false){
 const file=await get<File>(fileKey(entry.id),catalog())
 if(!file)throw Error()
 if(download){const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);return}
 if(/\.docx$/i.test(file.name)){
 const {default:Zip}=await import('jszip')
 const z=await Zip.loadAsync(file)
 const doc=new DOMParser().parseFromString(await z.file('word/document.xml')!.async('string'),'application/xml')
 R(Array.from(doc.getElementsByTagNameNS('*','p'),p=>Array.from(p.getElementsByTagNameNS('*','t'),t=>t.textContent).join('')).filter(Boolean))
 }else{
 const m=JSON.parse(await file.text())
 const counts=new Map<string,number>()
 for(const p of m.parts)counts.set(p.label,(counts.get(p.label)||0)+1)
 R([m.title,m.platform+' · '+m.parts.length+' chi tiết',...Array.from(counts,([k,n])=>n+' × '+k)])
 }
 Q('')
 }
 return <section className="materials"><label>＋ Thêm Word / mô hình<input hidden type="file" accept=".docx,.json" multiple onChange={async e=>{const files=Array.from(e.target.files||[]);e.target.value='';try{await update(await attach(folder,files))}catch{alert('Không thể lưu. Kiểm tra tệp DOCX hoặc JSON dưới 25 MB.')}}}/></label>
 {folder.files?.map(f=><div key={f.id}><button onClick={()=>open(f).catch(()=>alert('Không đọc được tài liệu.'))}>{f.name}</button><button onClick={()=>open(f,true)}>Tải về</button><button onClick={async()=>{if(confirm('Gỡ '+f.name+' khỏi thư mục?')){await update({...folder,files:folder.files?.filter(v=>v.id!==f.id)});await del(fileKey(f.id),catalog())}}}>Gỡ</button></div>)}
 {!!reading.length&&<div className="ss-overlay"><article><input placeholder="Tìm trong tài liệu" value={query} onChange={e=>Q(e.target.value)}/><button onClick={()=>R([])}>Đóng</button><section>{reading.filter(line=>line.toLowerCase().includes(query.toLowerCase())).map((p,j)=><p key={j}>{p}</p>)}</section></article></div>}</section>
}
