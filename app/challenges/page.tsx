'use client';
import {useEffect,useState,useRef} from 'react';
import catalog from './maps.json';


const levels=['Dễ','Trung bình','Khó'];
const groups=['Tất cả','Điều hướng','Thiết bị','VR Playground','Training mindX','Sân sáng tạo'];
const statuses=['Mọi trạng thái','Chưa làm','Đang làm','Đã giải'];
const maps=catalog.map((m,index)=>{
 const group=m.id.startsWith('workshop-')?5:m.id.startsWith('training-')?4:m.id.startsWith('mx-')?3:m.practice?2:1;
 const level=m.difficulty==='easy'?0:m.difficulty==='hard'?2:m.difficulty==='medium'?1:
 /-(art|grid|line|shape)$/.test(m.id)?0:/-(port|gates|shuffle|slalom|cargo)$/.test(m.id)?2:1;
 return {...m,group,level,index,title:m.name.replace(/^(Training )?\d+ · /,'')};
}).sort((a,b)=>a.level-b.level||a.group-b.group||a.index-b.index);
type Field=typeof maps[number];
const clean=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('đ','d');
const preview=(m:Field)=>'/blocky/previews/'+m.id+'.webp';
function Preview({map:m}:{map:Field}){
 const dialog=useRef<HTMLDialogElement>(null);
 const picture=<img className="plan" width={768} height={512} src={preview(m)} alt={'Góc nhìn 3D · '+m.title}/>;
 return <>
   <button type="button" className="open-preview" aria-label="Phóng to ảnh sa bàn" onClick={()=>dialog.current?.showModal()}>{picture}<span>Phóng to ↗</span></button>
   <dialog ref={dialog} aria-label={m.title} className="large-map">
     <header><strong>{m.title}</strong><button onClick={()=>dialog.current?.close()}>Đóng ×</button></header>
     {picture}
   </dialog>
 </>;
}
const batchSize=10;
export default function Challenges(){
 const [group,G]=useState(0),[level,L]=useState(-1),[status,S]=useState(0),[query,Q]=useState(''),[limit,setLimit]=useState(batchSize);
 const [selected,pick]=useState(''),[progress,set]=useState<Record<string,string>>({});
 useEffect(()=>{
  const read=()=>{try{set(Object.fromEntries(maps.map(m=>[m.id,localStorage.getItem('mx.challenge.'+m.id)||''])))}catch{}};
  read();window.addEventListener('pageshow',read);window.addEventListener('storage',read);
  return ()=>{window.removeEventListener('pageshow',read);window.removeEventListener('storage',read)}
 },[]);
 const state=(m:Field)=>progress[m.id]==='done'?3:progress[m.id]?2:1;
 const done=maps.filter(m=>state(m)===3).length;
 const results=maps.filter(m=>(!group||group===m.group)&&(level<0||m.level===level)&&(!status||state(m)===status)&&clean(m.name+' '+m.id+' '+groups[m.group]).includes(clean(query.trim())));
 const sentinel=useRef<HTMLDivElement>(null);
 const rows=results.slice(0,limit);
 const hasMore=rows.length<results.length;
 useEffect(()=>{
   const target=sentinel.current;
   if(!target || !hasMore) return;
   const observer=new IntersectionObserver(([entry])=>{
     if(entry.isIntersecting && entry.boundingClientRect.bottom>=0){
       observer.disconnect();
       setLimit(limit+batchSize);
     }
   },{rootMargin:'0px 0px 120px 0px'});
   observer.observe(target);
   return ()=>observer.disconnect();
 },[limit,hasMore,group,level,status,query]);
 const active=rows.find(m=>m.id===selected)||rows[0];
 return <>

 <section><div className="intro"><div><small>ROBOCODE / LUYỆN TẬP</small><h1>Thử thách sa bàn</h1></div><div className="track"><strong>{done} / {maps.length} bài đã giải</strong><progress value={done} max={maps.length}/><small>Tiến độ trên trình duyệt này</small></div></div>
 <nav>{groups.map((g,i)=><button key={g} aria-pressed={group===i} onClick={()=>{G(i);setLimit(batchSize)}}>{g} <span>{maps.filter(m=>!i||m.group===i).length}</span></button>)}</nav>
 <div className="challenge-grid"><div>
 <div className="filters"><input type="search" aria-label="Tìm bài" placeholder="Tìm tên bài hoặc sa bàn…" value={query} onChange={e=>{Q(e.target.value);setLimit(batchSize)}}/>
 <select aria-label="Độ khó" value={level} onChange={e=>{L(+e.target.value);setLimit(batchSize)}}><option value="-1">Mọi độ khó</option>{levels.map((l,i)=><option key={l} value={i}>{l}</option>)}</select>
 <select aria-label="Trạng thái" value={status} onChange={e=>{S(+e.target.value);setLimit(batchSize)}}>{statuses.map((s,i)=><option key={s} value={i}>{s}</option>)}</select></div>
 <div className="problem-list"><div className="row"><span></span><span>Đề bài · {results.length}</span><span>Nhóm sân</span><span>Độ khó</span></div>
 {rows.map(m=><button key={m.id} className="row" aria-pressed={active===m} onClick={()=>{pick(m.id);if(matchMedia('(max-width:820px)').matches)document.getElementById('question')?.scrollIntoView()}}>
 <span title={statuses[state(m)]} aria-label={statuses[state(m)]} className={'st'+state(m)}>{['','○','◐','✓'][state(m)]}</span><strong className="map-name"><img src={preview(m)} width={72} height={48} loading="lazy" alt=""/>{maps.indexOf(m)+1}. {m.title}</strong><span>{groups[m.group]}</span><b className={'lv'+m.level}>{levels[m.level]}</b></button>)}
 {!rows.length&&<p>Không có bài phù hợp. <button onClick={()=>{G(0);S(0);L(-1);setLimit(batchSize);Q('')}}>Xóa bộ lọc</button></p>}</div>
 {rows.length>0&&<div ref={sentinel} role="status" className="challenge-count">{rows.length} / {results.length} bài</div>}</div>
 {active&&<aside id="question"><small>{groups[active.group]} · {levels[active.level]} · {statuses[state(active)]}</small><h2>{active.title}</h2><Preview map={active}/><h3>Nhiệm vụ</h3><p>{active.description}</p>{active.group===5&&<a href={'/challenges/custom?template='+active.id}>Chỉnh sửa bản sao →</a>}<a href={'/blocky?challenge='+encodeURIComponent(active.id)}>{state(active)===3?'Giải lại':state(active)===2?'Tiếp tục':'Bắt đầu giải'} →</a></aside>}
 </div></section></>
}
