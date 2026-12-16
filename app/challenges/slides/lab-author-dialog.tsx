"use client";
import {useEffect,useRef,useState} from "react";
import {windExercises,type LabAuthorMode,type WindExercise} from "./lab-author";
import "../../components/form-dialog.css";

export default function LabAuthorDialog({pageNumber,canAttach,onApply,onClose}:{
 pageNumber:number;canAttach:boolean;
 onApply:(exercise:WindExercise,mode:LabAuthorMode,minutes:number)=>Promise<void>;
 onClose:()=>void;
}){
 const ref=useRef<HTMLDialogElement>(null);
 const [exercise,E]=useState<WindExercise>(1),[mode,M]=useState<LabAuthorMode>("insert"),[minutes,T]=useState(0);
 const [busy,B]=useState(false),[message,S]=useState("");
 const run=useRef(false);
 useEffect(()=>{const node=ref.current;node?.showModal();return ()=>node?.close();},[]);
 return <dialog ref={ref} className="app-form-dialog ss-lab-author" aria-labelledby="ss-lab-title"
  onCancel={e=>{e.preventDefault();if(!run.current)onClose();}}>
  <form onSubmit={async e=>{
   e.preventDefault();if(run.current)return;run.current=true;B(true);S("");
   try{await onApply(exercise,mode,minutes);}catch(error){S(error instanceof Error?error.message:"Chưa gắn được lab. Vui lòng thử lại.");}
   finally{run.current=false;B(false);}
  }}>
   <header><h2 id="ss-lab-title">Thêm lab lập trình 3D</h2><button type="button" aria-label="Đóng cửa sổ thêm lab" onClick={onClose} disabled={busy}>×</button></header>
   <p>VEX IQ · Cối xoay gió. Khi trình chiếu, lab mở mô hình 3D để chạy khối lệnh. Chế độ 2D chỉ dùng để thử hoặc khi thiết bị không mở được 3D.</p>
   <label>Nhiệm vụ
    <select autoFocus value={exercise} onChange={e=>E(Number(e.target.value) as WindExercise)}>
     {windExercises.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
    </select>
   </label>
   <p>{windExercises.find(p=>p.id===exercise)?.detail}</p>
   <label>Cách thêm vào bài
    <select value={mode} onChange={e=>M(e.target.value as LabAuthorMode)}>
     <option value="insert">Thêm cặp trang Nhiệm vụ và Đáp án</option>
     <option value="attach" disabled={!canAttach}>Gắn vào trang {pageNumber} và {pageNumber+1} đang có</option>
    </select>
   </label>
   {!canAttach&&<p>Để gắn vào hai trang có sẵn, chọn hai trang có nội dung, liền nhau và chưa gắn lab.</p>}
   {mode==="insert"&&<label>Đồng hồ luyện tập
    <select value={minutes} onChange={e=>T(Number(e.target.value))}>
     <option value="0">Không thêm</option>
     {[5,10,15,25].map(n=><option key={n} value={n}>{n} phút</option>)}
    </select>
   </label>}
   {mode==="attach"&&<p>Giữ nguyên nội dung và bố cục. Trang đầu là nhiệm vụ, trang ngay sau là đáp án.</p>}
   {message&&<p role="alert">{message}</p>}
   <footer><button type="button" disabled={busy} onClick={onClose}>Hủy</button>
    <button type="submit" className="app-dialog-submit" disabled={busy}>{busy?"Đang tải mẫu…":"Thêm lab"}</button>
   </footer>
  </form>
 </dialog>;
}
