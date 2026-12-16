"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {planWinch,winchStart,type WinchOp} from "./winch-run";
import "./delivery-lab.css";

type WinchProps={solution:boolean;close:()=>void;workspaceKey:string;starterXml?:string;onSaveStarter?:(xml:string)=>void};
export default function WinchLab({solution,close,workspaceKey,starterXml,onSaveStarter}:WinchProps){
 const editor=useRef<HTMLIFrameElement>(null),frame=useRef<HTMLIFrameElement>(null),job=useRef(0);
 const saved=useRef(onSaveStarter),initial=useRef(starterXml);
 const current=useRef({length:winchStart,angle:0}),model=useRef<"loading"|"ready"|"failed">("loading");
 const [mode,setMode]=useState(model.current),[useSVG,setSVG]=useState(false),[attempt,setAttempt]=useState(0);
 const [ready,setReady]=useState(false),[length,setLength]=useState(winchStart),[angle,setAngle]=useState(0);
 const [showCpp,setShowCpp]=useState(false),[lines,setLines]=useState<WinchOp[]>([]),[active,setActive]=useState("");
 const [message,setMessage]=useState("Thử chạy code mẫu hoặc đổi thời gian và chiều quay.");
 useEffect(()=>{saved.current=onSaveStarter;},[onSaveStarter]);
 const send=useCallback((data:unknown)=>editor.current?.contentWindow?.postMessage(data,location.origin),[]);
 const pose=useCallback((length:number,angle:number)=>{
  current.current={length,angle};setLength(length);setAngle(angle);
  if(model.current==="ready")frame.current?.contentWindow?.postMessage({channel:"slide-winch-pose",length,angle},location.origin);
 },[]);
 const stop=useCallback(()=>{cancelAnimationFrame(job.current);setActive("");send({highlight:null});},[send]);
 const reset=useCallback(()=>{stop();pose(winchStart,0);},[pose,stop]);
 useEffect(()=>{
  function receive(event:MessageEvent){
   if(event.origin!==location.origin)return;
   const d=event.data;
   if(event.source===frame.current?.contentWindow&&d?.channel==="slide-winch-cad"){
    if(d.status==="ready"){model.current="ready";setMode("ready");pose(current.current.length,current.current.angle);}
    if(d.status==="failed"){model.current="failed";setMode("failed");}
    return;
   }
   if(event.source!==editor.current?.contentWindow||d?.channel!=="iq-lesson")return;
   if(d.ready){setReady(true);if(!solution&&initial.current)send({loadStarter:initial.current,force:!!saved.current});return;}
   if(typeof d.starterXml==="string"&&d.starterXml.length<=48000){saved.current?.(d.starterXml);setMessage("Đã lưu khối lệnh vào bản soạn bài.");return;}
   if(d.error){stop();setMessage(d.error);return;}
   if(!Array.isArray(d.winchProgram))return;
   reset();setLines(d.winchProgram);
   try{
    const r=planWinch(d.winchProgram);
    let index=0,started:number|null=null;
    const highlight=()=>{const s=r.steps[index];setActive(s.id);send({highlight:s.id});};
    setMessage("Đang chạy khối lệnh…");highlight();
    function tick(now:number){
     if(started===null)started=now;
     const s=r.steps[index],t=Math.min(1,(now-started)/1000/s.duration);
     pose(s.start+(s.end-s.start)*t,s.angleStart+(s.angleEnd-s.angleStart)*t);
     if(t===1){
      index++;started=now;
      if(index===r.steps.length){
       stop();
       setMessage(r.limit?"Đã dừng ở giới hạn mô phỏng. Hãy giảm thời gian hoặc tốc độ.":r.missingStop?"Chưa có lệnh Stop motor. Thêm khối dừng để hoàn thành.":r.passed?"Hoàn thành! Tời đã di chuyển và dừng theo code.":"Tời chưa di chuyển. Thử Spin motor → Wait → Stop motor.");
       return;
      }
      highlight();
     }
     job.current=requestAnimationFrame(tick);
    }
    job.current=requestAnimationFrame(tick);
   }catch(error){setMessage(error instanceof Error?error.message:"Chưa chạy được chương trình.");}
  }
  window.addEventListener("message",receive);
  return ()=>{window.removeEventListener("message",receive);cancelAnimationFrame(job.current);};
 },[pose,reset,send,solution,stop]);
 useEffect(()=>{
  const timer=window.setTimeout(()=>{if(model.current==="loading"){model.current="failed";setMode("failed");}},15000);
  return ()=>window.clearTimeout(timer);
 },[attempt]);
 const fallback=useSVG||mode==="failed";
 const ropeY=70+length*.9;
 return <article className="windLab deliveryLab winchLab" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
  <header><strong>VEX IQ · Tời cuốn dây</strong><button type="button" onClick={close}>Trở về bài</button></header>
  <p>Sửa tốc độ, chiều quay hoặc thời gian chờ. Mô phỏng minh họa, không quy đổi thành tải nâng trên kit thật.</p>
  <main>
   <div className="iqSpace">
    <iframe title="Blockly VEX IQ · Tời" ref={editor} src={"/slides/iq-editor.html?winch=1&workspace="+encodeURIComponent(workspaceKey)+(solution?"&answer=1":"")}/>
    {!ready&&<span>Đang mở Blockly…</span>}
    {showCpp&&<pre>{lines.length?lines.map((op,i)=><div className={active===op.id?"active":""} key={i}>{op.cpp}</div>):"Bấm Chạy để sinh mã C++."}</pre>}
   </div>
   <aside>
    <div className="lab-control-row"><button disabled={!ready} onClick={()=>send("compile")}>▶ Chạy</button><button onClick={()=>{stop();setMessage("Đã dừng mô phỏng.");}}>Dừng</button><button onClick={()=>{reset();send("reset");setLines([]);setMessage("Đã khôi phục code mẫu.");}}>Làm lại</button><button onClick={()=>setShowCpp(x=>!x)}>Xem C++</button>{onSaveStarter&&!solution&&<button disabled={!ready} onClick={()=>send("exportStarter")}>Lưu khối lệnh vào slide</button>}</div>
    <div className="wind-render-options"><strong>{fallback?"Mô phỏng 2D":mode==="loading"?"Đang tải mô hình 3D":"Mô hình tời 3D"}</strong>
     {mode==="failed"?<button onClick={()=>{model.current="loading";setMode("loading");setSVG(false);setAttempt(x=>x+1);}}>Thử mở lại 3D</button>:<button onClick={()=>setSVG(x=>!x)}>{fallback?"Về mô hình 3D":"Thử chế độ 2D"}</button>}
    </div>
    <div className="deliveryVisual">
     <iframe key={attempt} title="Mô hình 3D · Tời VEX IQ" ref={frame} hidden={fallback} src="/slides/cad.html?winch=1#m-semib03"/>
     {fallback&&<svg viewBox="0 0 340 300" role="img" aria-label="Sơ đồ tời 2D">
      <rect width="340" height="300" rx="16" fill="#eef3fb"/>
      <path d="M65 265V48h208v217M41 265h72m129 0h73" fill="none" stroke="#6c7b94" strokeWidth="16" strokeLinecap="round"/>
      <g transform={`rotate(${angle*180/Math.PI},170,56)`}><circle cx="170" cy="56" r="26" fill="#5B3CB2"/><path d="M170 32V49m18 9h-12" stroke="#ffe078" strokeWidth="5" strokeLinecap="round"/></g>
      <path d={`M170 70v${length*.9}`} stroke="#253b58" strokeWidth="4"/>
      <rect x="145" y={ropeY} width="50" height="31" rx="5" fill="#0D9E91"/>
     </svg>}
    </div>
    <p>Dây mô phỏng: <strong>{Math.round(length)} mm</strong></p>
    <output role="status" aria-live="polite">{message}</output>
   </aside>
  </main>
 </article>;
}
