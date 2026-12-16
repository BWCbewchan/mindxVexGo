import {useEffect,useRef,useState} from 'react'
import './wind-lab.css'
type Instruction={id:string;cpp:string}
const touch='waitUntil(TouchLED.pressing());',bumper='waitUntil(Bumper.pressing());'
const spin='Motor.spin(forward);',stop='Motor.stop();',clear='Brain.Screen.clearScreen();'
const print=/^Brain\.Screen\.print\("([^"\\]*)"\);$/
const task=['Chạm để chạy','Nhấn để dừng','Sửa quạt chạy sớm']
const aim=['Khi bắt đầu, hiện READY. Chạm Touch LED để quay và hiện RUN.','Nối tiếp bài 1. Nhấn Bumper để dừng và hiện STOP.','Cánh quay khi chưa chạm. Sửa thứ tự rồi kiểm tra cả hai nút.']
export default function WindLab({id,solution,close,workspaceKey,starterXml,onSaveStarter}:{id:number;solution:boolean;close:()=>void;workspaceKey:string;starterXml?:string;onSaveStarter?:(xml:string)=>void}){
 const editor=useRef<HTMLIFrameElement>(null)
 const initialStarter=useRef(starterXml)
 const saveAction=useRef(onSaveStarter)
 useEffect(()=>{saveAction.current=onSaveStarter},[onSaveStarter])
 const [program,C]=useState<Instruction[]>([]),[ready,R]=useState(false),[show,H]=useState(false)
 const code=program.map(line=>line.cpp)
 function post(data:unknown){editor.current?.contentWindow?.postMessage(data,location.origin)}
 const [at,A]=useState(-1),[motor,M]=useState(false),[brain,B]=useState(''),[msg,S]=useState('Ghép lệnh rồi bấm Chạy.'),[ok,O]=useState(true)
 const frame=useRef<HTMLIFrameElement>(null)
 const [modelStatus,setModelStatus]=useState<"loading"|"ready"|"unavailable">("loading")
 const [prefer2d,setPrefer2d]=useState(false)
 const [modelAttempt,retryModel]=useState(0)
 const show2d=prefer2d||modelStatus==="unavailable"
 const command=code[at]
 function reset(){A(-1);M(false);B('');O(true);S('Sẵn sàng chạy lại.')}
 useEffect(()=>{
  function receive(e:MessageEvent){
    if(e.source!==editor.current?.contentWindow||e.origin!==location.origin||e.data?.channel!=='iq-lesson')return
        if(e.data.ready){
      R(true)
      if(!solution&&initialStarter.current)post({loadStarter:initialStarter.current,force:!!saveAction.current})
      return
    }
    if(typeof e.data.starterXml==="string"){
      if(!solution&&saveAction.current&&e.data.starterXml.length<=48000){
        saveAction.current(e.data.starterXml)
        S("Đã đưa khối lệnh vào bản nháp. Chờ Studio lưu bài.")
      }
      return
    }
    reset();C([])
    if(e.data.error){S(e.data.error);return}
    if(e.data.program){
      const lines:Instruction[]=e.data.program
      C(lines)
      const unsupported=lines.find(({cpp})=>![clear,spin,stop,touch,bumper].includes(cpp)&&!print.test(cpp))
      if(unsupported){S('Chưa mô phỏng lệnh '+unsupported.cpp);return}
      A(0)
    }
  }
  window.addEventListener('message',receive)
  return ()=>window.removeEventListener('message',receive)
 },[])
 useEffect(()=>post({highlight:program[at]?.id??null}),[program,at])
 useEffect(()=>{
  function observeModel(event:MessageEvent){
   if(event.origin!==location.origin||event.source!==frame.current?.contentWindow||event.data?.channel!=="studio-wind-cad")return
   if(event.data.status==="ready"||event.data.status==="unavailable")setModelStatus(event.data.status);
  }
  window.addEventListener("message",observeModel);
  const timeout=window.setTimeout(()=>setModelStatus(prev=>prev==="loading"?"unavailable":prev),10000);
  return ()=>{window.removeEventListener("message",observeModel);clearTimeout(timeout)};
 },[modelAttempt])
 useEffect(()=>{
  if(modelStatus==="ready")frame.current?.contentWindow?.postMessage(motor?"RUN":"STOP",location.origin);
 },[motor,modelStatus])
 useEffect(()=>{
 if(at<0)return
 if(command===touch||command===bumper){
 const good=command===touch?!motor&&brain==='READY':motor&&brain==='RUN'&&code.slice(0,at).includes(touch)
 if(!good)O(false)
 S(good?(command===touch?'Đang chờ chạm Touch LED.':'Đang chờ nhấn Bumper.'):command===touch&&motor?'Motor đã quay trước khi chạm. Hãy chuyển spin xuống sau wait until.':'Kiểm tra thông báo trên Brain trước lệnh chờ.')
 return
 }
 if(at===code.length){
 const passed=ok&&code.includes(touch)&&(id===1?motor&&brain==='RUN':code.includes(bumper)&&!motor&&brain==='STOP')
 S(passed?'Đạt nhiệm vụ! Hãy giải thích cách chương trình hoạt động.':'Chưa đạt. So sánh các tín hiệu và kết quả với yêu cầu.');return
 }
 S('Đang thực hiện · '+command);const t=setTimeout(()=>{
 if(command===clear)B('')
 const match=print.exec(command);if(match)B(v=>v+match[1])
 if(command===spin){M(true);if(!code.slice(0,at).includes(touch))O(false)}
 if(command===stop){M(false);if(!code.slice(0,at).includes(bumper))O(false)}
 A(at+1)
 },220)
 return()=>clearTimeout(t)
 },[at,program])
 return <article className="windLab" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
 <header><strong>{solution?'Đáp án':'Nhiệm vụ'} {id} · {task[id-1]}</strong><button onClick={close}>Trở về bài</button></header>
 <p>{aim[id-1]}</p>
 <main>
 <div className="iqSpace">
 <iframe title="Blockly VEX IQ" ref={editor} src={'/slides/iq-editor.html?id='+id+'&workspace='+encodeURIComponent(workspaceKey)+(solution?'&answer=1':'')}/>
 {!ready&&<span>Đang mở RoboCode IQ…</span>}
 {show&&<pre>{!program.length&&"Bấm Chạy để sinh mã C++."}{program.map((r,i)=><div key={i} className={i===at?'active':''}>{r.cpp}</div>)}</pre>}
 </div>
 <aside><div className="lab-control-row"><button disabled={!ready} onClick={()=>post('compile')}>▶ Chạy</button> <button onClick={reset}>Dừng</button> <button onClick={()=>post('reset')}>Làm lại</button> <button onClick={()=>{H(!show)}}>Xem C++</button>{onSaveStarter&&<button type="button" disabled={!ready} onClick={()=>post("exportStarter")}>Lưu khối lệnh vào slide</button>}</div>
 <div className="wind-render-options" role="group" aria-label="Hiển thị mô hình">
   <span>{modelStatus==="ready"&&!show2d?"Mô hình 3D":modelStatus==="loading"&&!show2d?"Đang mở 3D":"Mô phỏng 2D"}</span>
   {modelStatus==="unavailable"
    ? <button type="button" className="wind-view-switch" onClick={()=>{setModelStatus("loading");setPrefer2d(false);retryModel(x=>x+1)}}>Thử mở lại 3D</button>
    : <button type="button" className="wind-view-switch" onClick={()=>setPrefer2d(x=>!x)}>{show2d?"Về mô hình 3D":"Thử chế độ 2D"}</button>}
 </div>
 <div className="wind-visual">
   <iframe key={modelAttempt} ref={frame} hidden={show2d} title="Cối xoay gió 3D" src="/slides/cad.html#wind"/>
   {show2d&&<figure className="wind-fallback">
    <svg viewBox="0 0 380 245" role="img" aria-label={motor?"Cối xoay minh họa đang quay":"Cối xoay minh họa đang dừng"}>
     <rect x="1" y="1" width="378" height="243" rx="14" fill="#f0edf9"/>
     <path d="M42 207H338" stroke="#d3cce5" strokeWidth="2"/>
     <path d="M164 202l17-91h18l17 91z" fill="#6c5e9b" stroke="#4c3a74" strokeWidth="3" strokeLinejoin="round"/>
     <path d="M176 165l27-23m-24-2l25 24m-34 20l38 14" stroke="#bdb2dc" strokeWidth="4" fill="none"/>
     <rect x="135" y="197" width="114" height="15" rx="5" fill="#4a3b72"/>
     <circle cx="190" cy="102" r="73" fill="#fff" fillOpacity=".78"/>
     <g className={motor?"wind-rotor wind-rotor-running":"wind-rotor"}>
      {[0,120,240].map(n=><path key={n} d="M185 101C183 78 186 54 202 36C207 35 212 37 213 43C215 63 205 87 196 105Z" fill="#8955bf" stroke="#4c3a74" strokeWidth="2" transform={"rotate("+n+" 190 102)"}/>)}
      <circle cx="190" cy="102" r="12" fill="#ffca6f" stroke="#4c3a74" strokeWidth="2"/>
     </g>
    </svg>
    <figcaption>{modelStatus==="unavailable"?"Chưa mở được 3D trên thiết bị này. Chương trình vẫn chạy ở chế độ 2D.":"Cùng chương trình Blockly và cảm biến như mô hình 3D."}</figcaption>
   </figure>}
 </div>
 <strong>Brain　{brain||'—'}　·　Motor {motor?'quay':'dừng'}</strong>
 <div className="lab-control-row"><button disabled={command!==touch} onClick={()=>command===touch&&A(at+1)}>Chạm Touch LED</button> <button disabled={command!==bumper} onClick={()=>command===bumper&&A(at+1)}>Nhấn Bumper</button></div>
 <output role="status" aria-live="polite">{msg}</output></aside>
 </main></article>
}