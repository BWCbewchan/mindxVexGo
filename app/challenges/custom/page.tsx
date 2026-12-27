'use client';
import {useState,useEffect,useRef,useLayoutEffect} from 'react';
import {brushes,model,transform,blank,blocked,point,presets,stroke,type Board,type Environment} from './board';
import './editor.css';
import RobotLibrary,{mismatch} from './robot-library';
import Properties from './properties';
import {spec,type Options} from './objects.js';
import Piece from './piece';

const tools={wall:'Vật cản',post:'Cọc tròn',crate:'Thùng đẩy',disc:'Đĩa từ',line:'Vạch đen',red:'Ô đỏ',green:'Ô xanh lá',blue:'Ô xanh dương',cp:'Điểm kiểm tra',goal:'Đích',erase:'Tẩy'};
type Tool=keyof typeof tools;
import type {Controls,mount} from './scene.js';
const key='mx.custom.fields.v1';
function makeUuid(){
 if(typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function')return crypto.randomUUID();
 const b=new Uint8Array(16);
 if(typeof crypto!=='undefined'&&typeof crypto.getRandomValues==='function')crypto.getRandomValues(b);
 else for(let i=0;i<16;i++)b[i]=Math.floor(Math.random()*256);
 b[6]=(b[6]&0x0f)|0x40;
 b[8]=(b[8]&0x3f)|0x80;
 const h=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
 return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
}

export default function Editor(){
 const [boards,setBoards]=useState<Record<string,Board>>({});
 const [id,setId]=useState('');
 const [board,setBoard]=useState<Board>(blank);
 const [tool,choose]=useState<Tool>('wall');
 const [brush,setBrush]=useState('Kéo tự do');
 const [inspect,selectMode]=useState(false);
 const [cell,selectCell]=useState<number|null>(null);
 const [defaults,setDefaults]=useState<Record<string,Options>>({});
 const picked=cell===null?undefined:brushes.find(k=>board[k]?.includes(cell));
 const kind=picked||brushes.find(k=>k===tool);
 const active=picked&&cell!==null?cell:null;
 const options=active!==null?board.settings?.[active]||{}:defaults[tool]||{};
 const [message,notify]=useState('');
 const [history,record]=useState<Board[]>([]);
 const [future,redo]=useState<Board[]>([]);
 const [orbit,show]=useState(false);
 const host=useRef<HTMLDivElement>(null);
 const [failure,setFailure]=useState(false);
 const [scene,setScene]=useState<ReturnType<typeof mount>>();
 const events=useRef<Controls>({inspect:false,orbit:false,begin:()=>{},paint:()=>{},end:()=>{}});
 useLayoutEffect(()=>{events.current={inspect,orbit,begin,paint,end:()=>{drag.current=null}}});
 useEffect(()=>{
  let instance:ReturnType<typeof mount>|undefined,closed=false;
  const fail=()=>{if(!closed)setFailure(true)};
  import('./scene.js').then(({mount})=>{
   if(!closed&&host.current){instance=mount(host.current,events,fail);setScene(instance)}
  }).catch(fail);
  return ()=>{closed=true;instance?.dispose()};
 },[]);
 useEffect(()=>{if(scene){setFailure(false);scene.update(board,model(board),active)}},[scene,board,active]);
 const drag=useRef<{first:number,last:number,source:Board,mode:Tool|'move'}|null>(null);
 const unreachable=blocked(board);
 const delivery=!!board.disc?.length;
 const inside=board.disc?.some(i=>Math.abs(point(i).x-point(board.goal).x)<=1&&Math.abs(point(i).z-point(board.goal).z)<=1);
 const error=mismatch(board)||(inside?'Di chuyển đĩa ra ngoài vùng giao hàng.':unreachable===undefined?'':'Đường đến '+(unreachable===board.goal?'đích':board.cp.includes(unreachable)?'điểm '+(board.cp.indexOf(unreachable)+1):'đĩa')+' bị chặn');
 const [embedded,embed]=useState(false),[asking,ask]=useState<string|null>(null);
 const fresh=useRef<Board>(blank);
 const dirty=id?boards[id]!==board:board!==fresh.current;
 // Inside a slide the parent dialog waits for the finished field.
 const tell=(data:object)=>window.parent.postMessage({channel:'mx-field',...data},location.origin);
 useEffect(()=>{if(embedded)tell({dirty})},[embedded,dirty]);
 // The key stays inside this frame, so the dialog around it has to be told.
 useEffect(()=>{
  if(!embedded)return;
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.isComposing&&!e.defaultPrevented&&!document.querySelector('dialog[open]')){e.preventDefault();tell({escape:true})}};
  window.addEventListener('keydown',escape);
  return ()=>window.removeEventListener('keydown',escape);
 },[embedded]);
 useEffect(()=>{
  const template=new URLSearchParams(location.search).get('template');
  const index=Number(template?.replace('workshop-',''))-1;
  if(template?.startsWith('workshop-')&&presets[index])setBoard(presets[index]);
  let saved:Record<string,Board>={};
  try{saved=JSON.parse(localStorage.getItem(key)||'{}');setBoards(saved)}catch{notify('Không đọc được sa bàn đã lưu.')}
  if(window.parent!==window&&new URLSearchParams(location.search).has('embed')){
   embed(true);
   try{fresh.current=JSON.parse((window.frameElement as HTMLElement|null)?.dataset.board||'null')||{...blank,name:'Sa bàn '+(Object.keys(saved).length+1)}}catch{/* start empty */}
   setBoard(fresh.current);
  }},[]);
 const env=board.environment??{};
 const theme=env.theme??'studio';
 function configure(patch:Environment){edit({...board,environment:{...env,...patch}})}
 function edit(next:Board){
  record(h=>[...h.slice(-49),board]);redo([]);setBoard(next);notify('');
 }
 function undoStep(forward=false){
  const source=forward?future:history;
  if(!source.length)return;
  (forward?record:redo)(a=>[...a,board]);
  (forward?redo:record)(source.slice(0,-1));
  setBoard(source[source.length-1]);notify('');
 }
 useEffect(()=>{
  function keyboard(e:KeyboardEvent){
   if(e.target instanceof HTMLInputElement||!(e.ctrlKey||e.metaKey))return;
   const k=e.key.toLowerCase();
   if(k==='z'||k==='y'){e.preventDefault();undoStep(k==='y'||e.shiftKey)}
  }
  window.addEventListener('keydown',keyboard);
  return ()=>window.removeEventListener('keydown',keyboard);
 });
 function changeOptions(o:Options){
  if(active===null)setDefaults({...defaults,[tool]:{...options,...o}});
  else edit({...board,settings:{...board.settings,[active]:{...options,...o}}});
 }
 function open(next:string){
  if(dirty&&asking!==next)return ask(next);
  ask(null);
  selectCell(null);selectMode(false);choose('wall');setId(next);setBoard(boards[next]||fresh.current);record([]);redo([]);notify('');show(false);
 }
 function paint(i:number){
  const d=drag.current;
  if(!d||i<0||i>=225)return;
  const {source,mode,first,last}=d;
  d.last=i;
  if(mode==='move'){
   const k=brushes.find(k=>source[k]?.includes(first));
   if(!k||i===112||i===source.goal||source.cp.includes(i)||brushes.some(t=>source[t]?.includes(i)))return;
   const settings={...source.settings,[i]:source.settings?.[first]||{}};
   delete settings[first];
   setBoard({...source,settings,[k]:source[k]?.map(n=>n===first?i:n)});selectCell(i);return;
  }
  if(mode!=='cp'&&mode!=='goal'){
   let path=stroke(brush==='Kéo tự do'?last:first,i);
   if(brush==='Khung'||brush==='Tô vùng'){
    const x1=Math.min(first%15,i%15),x2=Math.max(first%15,i%15);
    const z1=Math.floor(Math.min(first,i)/15),z2=Math.floor(Math.max(first,i)/15);
    path=[];
    for(let z=z1;z<=z2;z++)for(let x=x1;x<=x2;x++){
     if(brush==='Tô vùng'||x===x1||x===x2||z===z1||z===z2)path.push(z*15+x);
    }
   }
   const cells=path.filter(n=>n!==112&&n!==source.goal);
   setBoard(current=>{
    const b=brush==='Kéo tự do'?current:source;
    const next={...b,settings:{...b.settings}};
    for(const [n,c] of (b.disc||[]).entries())if(!next.settings[c]?.color)next.settings[c]={...next.settings[c],color:spec('disc',n).color};
    for(const c of cells){
     if(mode==='erase'){delete next.settings[c];continue}
     if(b.cp.includes(c)||b[mode]?.includes(c))continue;
     next.settings[c]=mode==='disc'?{color:'red',...defaults[mode]}:{...defaults[mode]};
    }
    for(const k of brushes){
     if(k===mode)next[k]=[...new Set([...(b[k]||[]),...cells.filter(n=>!b.cp.includes(n))])];
     else if(b[k])next[k]=b[k].filter(n=>!cells.includes(n));
    }
    if(mode==='erase')next.cp=b.cp.filter(n=>!cells.includes(n));
    return next;
   });
  }else if(i!==112&&!brushes.some(k=>source[k]?.includes(i))&&!source.cp.includes(i)&&i!==source.goal){
   if(mode==='goal')setBoard({...source,goal:i});
   else setBoard({...source,cp:source.cp.includes(first)?source.cp.map(n=>n===first?i:n):[...source.cp,i]});
  }else if(first===i)setBoard(source);
 }
 function begin(i:number){
  if(inspect){
   const existing=brushes.some(k=>board[k]?.includes(i));
   selectCell(existing?i:null);
   if(!existing)return;
   drag.current={first:i,last:i,source:board,mode:'move'};
   record(h=>[...h.slice(-49),board]);redo([]);return;
  }
  if(i===112||delivery&&tool==='cp'||board.cp.length&&tool==='disc')return;
  selectCell(brushes.some(k=>k===tool)&&!board.cp.includes(i)&&i!==board.goal?i:null);
  const mode=tool!=='erase'&&board.cp.includes(i)?'cp':i===board.goal?'goal':tool;
  drag.current={first:i,last:i,source:board,mode};
  record(h=>[...h.slice(-49),board]);redo([]);notify('');paint(i);
 }
 function save(run=false,copy=false){
  if(!board.name.trim())return notify('Hãy đặt tên cho sa bàn.');
  if((run||embedded)&&error)return;
  try{
   const uid=(!copy&&id)||'custom-'+makeUuid();
   const saved=copy?{...board,name:board.name.slice(0,49)+' · Bản sao'}:board;
   let all:Record<string,Board>={...boards,[uid]:saved},kept=true;
   try{
    all={...JSON.parse(localStorage.getItem(key)||'{}'),[uid]:saved};
    localStorage.setItem(key,JSON.stringify(all));
   }catch(e){
    // The slide stores the field itself, so a full browser store must not lose the drawing.
    if(!embedded)throw e;
    kept=false;
   }
   setBoards(all);setId(uid);setBoard(saved);notify('Đã lưu trên trình duyệt này.');
   if(embedded)tell({board:{...saved,robot:undefined},kept});
   else if(run)location.assign('/blocky?challenge='+uid);
  }catch{notify('Không thể lưu. Hãy kiểm tra dung lượng trình duyệt.')}
 }
 return <section className={embedded?"designer embedded":"designer"}>
 <div className="intro"><h1>Tạo sa bàn 3D</h1>
 <div className="actions">
 <button disabled={!history.length} title="Ctrl+Z" onClick={()=>undoStep()}>↶ Hoàn tác</button>
 <button disabled={!future.length} title="Ctrl+Y" onClick={()=>undoStep(true)}>↷ Làm lại</button>
 <button onClick={()=>edit(transform(board,false))}>Xoay sân 90°</button>
 <button onClick={()=>edit(transform(board,true))}>Lật ngang</button>
 <button onClick={()=>{edit({...blank,name:board.name,environment:board.environment,robot:board.robot});selectCell(null);selectMode(false);choose('wall');show(false)}}>Xóa sân</button>
 </div></div>
 <div className="workbench">
 <div className="field-panel">
 <div className="tool-rail"><small>Góc nhìn</small> <div className="camera-tools">
 <button aria-pressed={!orbit&&!inspect} onClick={()=>{show(false);selectMode(false)}}>Vẽ</button>
 <button aria-pressed={!orbit&&inspect} onClick={()=>{show(false);selectMode(true)}}>Chọn / Di chuyển</button>
 <button aria-pressed={orbit} onClick={()=>show(true)}>Xoay góc nhìn</button>
 <button onClick={()=>scene?.reset()}>Đặt lại góc</button>
 </div>
 {!inspect&&!orbit&&tool!=='cp'&&tool!=='goal'&&<label className="brush-type">Kiểu vẽ<select value={brush} onChange={e=>setBrush(e.target.value)}>{['Kéo tự do','Đường thẳng','Khung','Tô vùng'].map(b=><option key={b}>{b}</option>)}</select></label>}
 <div className="palette">
 {([['Vật thể',['wall','post','crate','disc']],['Mặt sân',['line','red','green','blue']],['Nhiệm vụ',['cp','goal','erase']]] as [string,Tool[]][]).map(([title,keys])=><div key={title}><small>{title}</small>
 <div className="field-tools">{keys.map(k=><button key={k} disabled={k==='cp'&&delivery||k==='disc'&&!!board.cp.length} aria-pressed={!orbit&&!inspect&&tool===k} onClick={()=>{selectMode(false);selectCell(null);choose(k);show(false)}}><Piece kind={k}/>{tools[k]}</button>)}</div></div>)}
 </div></div>
  <div className="viewport">
 <div ref={host} className="field-view" aria-label="Sa bàn 3D tương tác">
 {failure?<strong>Không tải được mô hình. Kiểm tra WebGL hoặc tải lại trang.</strong>:<small>Đang tải sa bàn 3D…</small>}
 </div>
 <div className="hud">{orbit?'Kéo để xoay':inspect?'Chọn hoặc kéo vật thể':tools[tool]+' · Kéo để đặt'}<span>Chuột phải để xoay · Cuộn để thu phóng</span></div>
 </div>
 </div> <div className="field-settings">
  {kind&&(!inspect||picked)&&<details className="config-piece" open={!!picked||kind==='disc'||kind==='crate'}>
 <summary>{tools[kind]} · {active===null?'Cài đặt nét vẽ':'X '+point(active).x*200+' · Z '+point(active).z*200+' mm'}</summary>
 <Properties kind={kind} index={active===null?-1:board[kind]?.indexOf(active)??-1} settings={options} change={changeOptions}
 apply={()=>{
  const settings={...board.settings};
  const color=spec(kind,board[kind]?.indexOf(active!)??0,options).color;
  for(const c of board[kind]||[])settings[c]={...options,color};
  edit({...board,settings});
 }}
 remove={()=>{const settings={...board.settings};for(const [n,c] of (board.disc||[]).entries())if(!settings[c]?.color)settings[c]={...settings[c],color:spec('disc',n).color};delete settings[active!];edit({...board,settings,[kind]:board[kind]?.filter(c=>c!==active)});selectCell(null)}}
 copy={()=>{setDefaults({...defaults,[kind]:{...options,color:spec(kind,board[kind]?.indexOf(active!)??0,options).color}});choose(kind);selectMode(false);selectCell(null);show(false);notify('Chọn ô để đặt bản sao.')}}/>
 </details>}
 <strong className="panel-title">Cấu hình sa bàn</strong><label>Sa bàn đã lưu<select value={id} onChange={e=>open(e.target.value)}><option value="">+ Tạo sân mới</option>{Object.entries(boards).map(([k,b])=><option key={k} value={k}>{b.name}</option>)}</select></label>
 {asking!==null&&<p role="alert" className="ask-drop">Bỏ thay đổi chưa lưu trên sân này? <button onClick={()=>open(asking)}>Bỏ thay đổi</button> <button onClick={()=>ask(null)}>Vẽ tiếp</button></p>}
 <label>Tên sa bàn<input maxLength={60} value={board.name} onChange={e=>{setBoard({...board,name:e.target.value});notify('')}}/></label>
 <label>Dùng mẫu<select value="" onChange={e=>{const b=presets[+e.target.value];if(b){edit({...b,environment:board.environment,robot:board.robot,name:id?board.name:b.name});selectCell(null);selectMode(false);choose('wall');show(false)}}}><option value="" disabled>Chọn bố cục…</option>{presets.map((b,i)=><option key={i} value={i}>{b.name}</option>)}</select></label>
 <details className="env-panel">
  <summary>Tạo môi trường</summary>
  <div className="env-themes" role="group" aria-label="Cảnh 3D">
   {([['studio','Mặc định'],['park','Công viên'],['city','Đô thị'],['desert','Sa mạc'],['alpine','Rừng tuyết']] as const).map(([value,title])=>
    <button key={value} aria-pressed={theme===value} onClick={()=>configure({theme:value})}><i className={value} aria-hidden="true"/>{title}</button>)}
  </div>
  <label>Ánh sáng<select value={env.light??'day'} onChange={e=>configure({light:e.target.value as Environment['light']})}>
   <option value="day">Ban ngày</option><option value="sunset">Hoàng hôn</option><option value="night">Ban đêm</option>
  </select></label>
  {theme!=='studio'&&<label>Mật độ cảnh vật<select value={env.density??6} onChange={e=>configure({density:Number(e.target.value) as Environment['density']})}>
   <option value={3}>Thưa</option><option value={6}>Vừa</option><option value={9}>Dày</option>
  </select></label>}
  <p>Cảnh ngoài biên chỉ để trang trí. Cuộn để thu nhỏ và xem toàn cảnh.</p>
  <button onClick={()=>edit({...board,environment:undefined})}>Đặt lại môi trường</button>
 </details>
 {!embedded&&<RobotLibrary board={board} onPick={robot=>edit({...board,robot})}/>}
 <div className="route-info">
 <p>{delivery?'Giao '+board.disc?.length+' đĩa đến cờ. Xóa hết đĩa để dùng điểm kiểm tra.':board.cp.length?'Qua '+board.cp.length+' điểm theo thứ tự. Xóa các điểm để dùng đĩa từ.':'Đến đích, thêm điểm kiểm tra hoặc đặt đĩa từ để tạo nhiệm vụ giao hàng.'}</p>
 {error?<b role="alert">{error}</b>:<b>✓ Các mốc thông nhau trên lưới</b>}</div>
 {board.cp.length>0&&<div className="route-order">{board.cp.map((c,i)=><div key={c}><span>{i+1}</span> X {point(c).x} · Z {point(c).z}
 {[-1,1].map(delta=><button key={delta} aria-label={(delta<0?'Đưa lên ':'Đưa xuống ')+(i+1)} disabled={board.cp[i+delta]===undefined} onClick={()=>{const cp=[...board.cp];cp[i]=cp[i+delta];cp[i+delta]=c;edit({...board,cp})}}>{delta<0?'↑':'↓'}</button>)}</div>)}</div>}
 {!embedded&&<><div className="save-row"><button onClick={()=>save()}>Lưu sa bàn</button>
 <button onClick={()=>save(false,true)}>Lưu bản sao</button></div>
 <button className="launch" disabled={!!error} onClick={()=>save(true)}>Lưu và mở RoboCode 3D →</button></>}
 {!embedded&&<small role="status">{message||(dirty?'Chưa lưu thay đổi':'Lưu trên trình duyệt này')}</small>}
 {embedded&&<div className="use-field"><button className="launch" disabled={!!error} onClick={()=>save()}>Dùng sa bàn này</button>
 <small role="status">{message||error||(dirty?'Sa bàn chưa lưu':'Vẽ xong thì bấm nút này')}</small></div>}
 </div></div></section>
}
