"use client";
import {useEffect,useRef,useState} from "react";
import {studioLabs,studioModels,type LabInsertMode,type StudioModel} from "./studio-tools";
import "../../components/form-dialog.css";

export default function StudioLabDialog({pageNumber,canOne,canAttach,onApply,onClose}:{
 pageNumber:number;canOne:boolean;canAttach:boolean;
 onApply:(key:string,mode:LabInsertMode,minutes:number)=>Promise<void>;onClose:()=>void;
}){
 const ref=useRef<HTMLDialogElement>(null);const [key,K]=useState("wind-1"),[mode,M]=useState<LabInsertMode>("insert"),[minutes,T]=useState(0),[message,S]=useState(""),[busy,B]=useState(false);
 useEffect(()=>{const d=ref.current;d?.showModal();return()=>d?.close()},[]);
 const entry=studioLabs.find(x=>x.key===key)!;
 return <dialog ref={ref} className="app-form-dialog ss-lab-author" aria-labelledby="ss-native-lab-title" onCancel={e=>{e.preventDefault();if(!busy)onClose();}}>
 <form onSubmit={async e=>{e.preventDefault();if(busy)return;B(true);S("");try{await onApply(key,mode,minutes);}catch(err){S(err instanceof Error?err.message:"Chưa thêm được lab.");}finally{B(false);}}}>
 <header><h2 id="ss-native-lab-title">Thêm lab lập trình 3D</h2><button type="button" aria-label="Đóng" onClick={onClose}>×</button></header>
 <label>Mẫu lập trình<select autoFocus value={key} onChange={e=>K(e.target.value)}>{["SEMIB 01","SEMIB 02","SEMIB 03"].map(group=><optgroup key={group} label={group}>{studioLabs.filter(x=>x.group===group).map(x=><option key={x.key} value={x.key}>{x.label}</option>)}</optgroup>)}</select></label>
 <div className="ss-lab-preview"><img alt="" src={studioModels[entry.model].thumb}/><p>{entry.task}</p></div>
 <label>Cách thêm<select value={mode} onChange={e=>M(e.target.value as LabInsertMode)}>
 <option value="insert">Tạo cặp slide nhiệm vụ và đáp án</option>
 <option value="one" disabled={!canOne}>Gắn vào slide {pageNumber} đang mở</option>
 <option value="attach" disabled={!canAttach}>Gắn cặp vào slide {pageNumber} và {pageNumber+1}</option>
 </select></label>
 <label>Đồng hồ luyện tập<select value={minutes} onChange={e=>T(Number(e.target.value))}>{[0,5,10,15,25].map(n=><option value={n} key={n}>{n?n+" phút":"Không thêm"}</option>)}</select></label>
 <p>Lab mở ngay trong trình chiếu; Blockly sinh mã C++ để đọc đối chiếu.</p>
 {message&&<p role="alert">{message}</p>}
 <footer><button type="button" disabled={busy} onClick={onClose}>Hủy</button><button className="app-dialog-submit" disabled={busy} type="submit">{busy?"Đang thêm…":"Thêm lab"}</button></footer>
 </form></dialog>;
}

export function StudioModelDialog({onPick,onClose}:{onPick:(model:StudioModel)=>void;onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null),[query,Q]=useState("");
 useEffect(()=>{const d=ref.current;d?.showModal();return()=>d?.close()},[]);
 const filtered=studioModels.filter(m=>(m.label+" "+m.id).toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi")));
 return <dialog ref={ref} className="app-form-dialog ss-lab-author ss-model-picker" aria-labelledby="ss-native-model-title" onCancel={e=>{e.preventDefault();onClose()}}>
 <header><h2 id="ss-native-model-title">Chọn mô hình 3D</h2><button type="button" onClick={onClose} aria-label="Đóng">×</button></header>
 <label>Tìm theo tên hoặc mã<input autoFocus value={query} onChange={e=>Q(e.target.value)}/></label>
 <div className="ss-model-grid">{filtered.map(m=><button key={m.id} type="button" onClick={()=>onPick(m)}><img alt="" src={m.thumb}/><span>{m.label}</span></button>)}</div>
 {!filtered.length&&<p>Không tìm thấy mô hình trong thư viện.</p>}
 </dialog>;
}
