import {useRef,useState} from 'react';
import robots from './robots.json';
import {model,type Board} from './board';

function details(r:typeof robots[number]){
 return [r.motors+' động cơ',r.eye==='down'?'Eye ↓':r.eye?'Eye':'',r.magnet?'Nam châm':'',r.led?'LED Bumper':''].filter(Boolean).join(' · ');
}
export function mismatch(b:Board,r=robots.find(r=>r.slug===model(b))!){
 if(b.disc?.length&&!r.magnet)return 'Cần nam châm điện để giao đĩa.';
 if((b.line?.length||b.blue?.length||b.green?.length||b.red?.length)&&r.eye!=='down')return 'Cần Eye hướng xuống để đọc mặt sân.';
 if(r.motors===1&&[...b.cp,b.goal].some(i=>i%15!==7))return 'Xe một động cơ chỉ tiến và lùi.';
 return '';
}
export default function RobotLibrary({board,onPick}:{board:Board,onPick:(slug?:string)=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [query,search]=useState('');
 const [compatible,filter]=useState(true);
 const current=robots.find(r=>r.slug===model(board))!;
 const rows=robots.filter(r=>(!compatible||!mismatch(board,r))&&(r.title+' '+details(r)).toLowerCase().includes(query.trim().toLowerCase()));
 function pick(slug?:string){onPick(slug);dialog.current?.close()}
 return <>
 <button className="robot-choice" onClick={()=>{search('');filter(true);dialog.current?.showModal()}}>
 <img src={current.picture} alt=""/><span><small>{board.robot?'Đã chọn':'Tự động'}</small><strong>{current.title}</strong>{details(current)}</span>
 <b>Chọn mô hình từ thư viện →</b></button>
 <dialog ref={dialog} className="robot-library" aria-label="Thư viện robot">
 <div className="library-top"><strong>Thư viện robot VEX GO</strong><button onClick={()=>dialog.current?.close()}>Đóng ×</button></div>
 <div className="library-options"><input type="search" placeholder="Tìm robot, thiết bị…" aria-label="Tìm robot" value={query} onChange={e=>search(e.target.value)}/>
 <label><input type="checkbox" checked={compatible} onChange={e=>filter(e.target.checked)}/> Phù hợp với sân</label>
 <button onClick={()=>pick()}>Tự chọn theo sân</button></div>
 <div className="robot-cards">{rows.map(r=><button key={r.slug} aria-pressed={current.slug===r.slug} onClick={()=>pick(r.slug)} disabled={!!mismatch(board,r)}>
 <img src={r.picture} alt="" loading="lazy"/><strong>{r.title}</strong><small>{details(r)}</small>
 {mismatch(board,r)&&<em>{mismatch(board,r)}</em>}</button>)}</div>
 {!rows.length&&<p>Không tìm thấy mô hình phù hợp.</p>}
 </dialog></>
}