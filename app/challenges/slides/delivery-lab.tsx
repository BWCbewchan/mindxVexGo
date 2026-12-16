"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {deliveryCourses,deliveryVerdict,planDelivery,positionAt,routeSample,type DeliveryOp,type DeliveryPose} from "./delivery-run";
import "./delivery-lab.css";

type Props={course:string;solution:boolean;close:()=>void;workspaceKey:string;starterXml?:string;onSaveStarter?:(xml:string)=>void};
export default function DeliveryLab({course:courseKey,solution,close,workspaceKey,starterXml,onSaveStarter}:Props){
 const course=deliveryCourses[courseKey];
 const editor=useRef<HTMLIFrameElement>(null),frame=useRef<HTMLIFrameElement>(null),job=useRef(0),latest=useRef(course.start),save=useRef(onSaveStarter);
 const [pose,setPose]=useState(course.start),[visited,setVisited]=useState(0),[ready,setReady]=useState(false),[showCpp,setShowCpp]=useState(false);
 const [cad,setCad]=useState<"loading"|"ready"|"failed">("loading"),[try2D,setTry2D]=useState(false),[attempt,setAttempt]=useState(0);
 const [lines,setLines]=useState<DeliveryOp[]>([]),[active,setActive]=useState(""),[message,setMessage]=useState("Ghép khối lệnh, rồi bấm Chạy.");
 const cadRef=useRef(cad),initialXml=useRef(starterXml);
 const use2d=try2D||cad==="failed";
 useEffect(()=>{save.current=onSaveStarter},[onSaveStarter]);
 const post=useCallback((data:unknown)=>editor.current?.contentWindow?.postMessage(data,location.origin),[]);
 const showPose=useCallback((p:DeliveryPose)=>{
  latest.current=p;setPose(p);
  if(cadRef.current==="ready")frame.current?.contentWindow?.postMessage({channel:"slide-delivery-pose",pose:p,course},location.origin);
 },[course]);
 const stop=useCallback(()=>{cancelAnimationFrame(job.current);setActive("");post({highlight:null});},[post]);
 const reset=useCallback(()=>{stop();showPose(course.start);setVisited(0);},[course,showPose,stop]);
 useEffect(()=>{
  function messageEvent(event:MessageEvent){
   if(event.origin!==location.origin)return;
   const data=event.data;
   if(event.source===frame.current?.contentWindow&&data?.channel==="slide-delivery-cad"){
    if(data.status==="failed"){cadRef.current="failed";setCad("failed");}
    if(data.status==="ready"){cadRef.current="ready";setCad("ready");showPose(latest.current);}
    return;
   }
   if(event.source!==editor.current?.contentWindow||data?.channel!=="iq-lesson")return;
   if(data.ready){setReady(true);if(!solution&&initialXml.current)post({loadStarter:initialXml.current,force:!!save.current});return;}
   if(typeof data.starterXml==="string"&&data.starterXml.length<=48000){save.current?.(data.starterXml);setMessage("Đã đưa khối lệnh vào bản nháp.");return;}
   if(data.edited)return;
   if(data.error){stop();setMessage(data.error);return;}
   if(!data.deliveryProgram)return;
   reset();setLines(data.deliveryProgram);
   try{
    const {steps,driving}=planDelivery(course,data.deliveryProgram);
    let index=0,stepStart:number|null=null,prevT=0,seen=0;
    setMessage("Xe đang chạy.");
    const startStep=()=>{setActive(steps[index].id);post({highlight:steps[index].id});};
    startStep();
    function tick(now:number){
     if(stepStart===null)stepStart=now;
     const step=steps[index],t=Math.min(1,(now-stepStart)/1000/step.seconds);
     const pieces=Math.max(1,Math.ceil((t-prevT)*Math.hypot(step.b.x-step.a.x,step.b.z-step.a.z)/.07));
     for(let n=1;n<=pieces;n++){
      const p=positionAt(step,prevT+(t-prevT)*n/pieces),state=routeSample(course,p,seen);
      if(state.visited!==seen){seen=state.visited;setVisited(seen);}
      if(state.hit||state.outside){showPose(p);stop();setMessage(state.hit?"Xe chạm vật cản. Hãy sửa đường đi.":"Xe ra khỏi sa bàn. Hãy sửa quãng đường hoặc góc rẽ.");return;}
     }
     const p=positionAt(step,t);showPose(p);prevT=t;
     if(t===1){
      index++;stepStart=now;prevT=0;
      if(index===steps.length){
       stop();const result=deliveryVerdict(course,seen,p,driving);
       setMessage(driving?"Xe chưa có lệnh dừng. Thêm stop driving.":result.passed?"Đạt nhiệm vụ! Xe đã dừng ở đích.": "Chưa đạt. Kiểm tra thứ tự các trạm và vị trí dừng. Sai lệch: "+Math.round(result.gap*100)+" cm trên sa bàn ảo.");
       return;
      }
      startStep();
     }
     job.current=requestAnimationFrame(tick);
    }
    job.current=requestAnimationFrame(tick);
   }catch(error){setMessage(error instanceof Error?error.message:"Không chạy được chương trình.");}
  }
  window.addEventListener("message",messageEvent);
  return ()=>{window.removeEventListener("message",messageEvent);cancelAnimationFrame(job.current);};
 },[course,post,reset,showPose,solution,stop]);
 useEffect(()=>{
  const timer=window.setTimeout(()=>{if(cadRef.current==="loading"){cadRef.current="failed";setCad("failed");}},20000);
  return ()=>window.clearTimeout(timer);
 },[attempt]);
 return <article className="windLab deliveryLab" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
  <header><strong>{solution?"Đáp án":"Nhiệm vụ"} · {course.title}</strong><button type="button" onClick={close}>Trở về bài</button></header>
  <p>Thử lệnh trên sa bàn ảo. Sau đó đo và kiểm chứng lại trên kit VEX IQ thật.</p>
  <main>
   <div className="iqSpace">
    <iframe title="Blockly VEX IQ · Xe giao hàng" ref={editor} src={"/slides/iq-editor.html?delivery="+courseKey+"&workspace="+encodeURIComponent(workspaceKey)+(solution?"&answer=1":"")}/>
    {!ready&&<span>Đang mở RoboCode IQ…</span>}
    {showCpp&&<pre>{lines.length?lines.map((op,i)=><div className={active===op.id?"active":""} key={i}>{op.cpp}</div>):"Bấm Chạy để sinh mã C++."}</pre>}
   </div>
   <aside>
    <div className="lab-control-row"><button disabled={!ready} onClick={()=>post("compile")}>▶ Chạy</button><button onClick={()=>{stop();setMessage("Đã dừng lượt chạy.");}}>Dừng</button><button onClick={()=>{reset();post("reset");setLines([]);setMessage("Sẵn sàng chạy lại.");}}>Làm lại</button><button onClick={()=>setShowCpp(x=>!x)}>Xem C++</button>{onSaveStarter&&!solution&&<button disabled={!ready} onClick={()=>post("exportStarter")}>Lưu khối lệnh vào slide</button>}</div>
    <div className="wind-render-options"><strong>{use2d?"Sa bàn 2D":cad==="loading"?"Đang mở sa bàn 3D":"Sa bàn 3D"}</strong>{cad==="failed"?<button onClick={()=>{cadRef.current="loading";setCad("loading");setTry2D(false);setAttempt(i=>i+1);}}>Thử mở lại 3D</button>:<button onClick={()=>setTry2D(x=>!x)}>{use2d?"Về mô hình 3D":"Thử chế độ 2D"}</button>}</div>
    <div className="deliveryVisual">
     <iframe key={attempt} title="Sa bàn 3D · Xe VEX IQ" ref={frame} hidden={use2d} src={"/slides/cad.html?delivery="+courseKey+"#m-semib02"}/>
     {use2d&&<svg viewBox="0 0 700 600" role="img" aria-label="Mô phỏng xe giao hàng 2D">
      <rect width="700" height="600" rx="16" fill="#e5ecf6"/>
      {Array.from({length:6},(_,i)=><path key={"h"+i} d={"M0 "+(i*100)+"h700"} stroke="#9ba1b9" opacity=".5"/>)}
      {Array.from({length:7},(_,i)=><path key={"v"+i} d={"M"+(i*100)+" 0v600"} stroke="#9ba1b9" opacity=".5"/>)}
      <circle cx={course.start.x*100} cy={course.start.z*100} r="24" fill="#283d91"/><text x={course.start.x*100} y={course.start.z*100+7} fill="white" textAnchor="middle" fontSize="20">A</text>
      {course.goals.map((p,i)=><g key={i}><circle cx={p.x*100} cy={p.z*100} r="24" fill={i<visited?"#00715c":i===course.goals.length-1?"#9b2468":"#234f93"}/><text x={p.x*100} y={p.z*100+7} fill="white" textAnchor="middle" fontSize="17">{i===course.goals.length-1?"ĐÍCH":"CP"+(i+1)}</text></g>)}
      {course.obstacles.map((p,i)=><rect key={i} x={p.x*100-25} y={p.z*100-25} width="50" height="50" rx="6" fill="#b3313f"/>)}
      <g transform={`translate(${pose.x*100} ${pose.z*100}) rotate(${pose.heading})`}><rect x="-15" y="-11" width="30" height="22" rx="3" fill="#ffc44d" stroke="#2a3251" strokeWidth="2"/><path d="M0 0h21m0 0-7-5m7 5-7 5" stroke="#223763" strokeWidth="3"/></g>
     </svg>}
    </div>
    <p>Trạm đã qua: <strong>{visited}/{course.goals.length}</strong>. Ô lưới: 1.000 mm (sa bàn ảo).</p>
    <output role="status" aria-live="polite">{message}</output>
   </aside>
  </main>
 </article>;
}
