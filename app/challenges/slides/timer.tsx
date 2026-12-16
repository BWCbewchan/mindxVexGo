import {useEffect,useState} from 'react'
import type {Page} from './deck'
type Clock={until:number;left:number}
export default function LessonTimer({page}:{page:Page}){
 const [clocks,C]=useState<Record<string,Clock>>({})
 const [now,N]=useState(Date.now)
 const stage=page.timer
 const id=stage?stage.name+'-'+stage.minutes:''
 const full=(stage?.minutes||0)*60000
 const current=clocks[id]||{until:0,left:full}
 const left=current.until?Math.max(0,current.until-now):current.left
 useEffect(()=>{
 if(!current.until||!left)return
 const interval=setInterval(()=>N(Date.now()),250)
 return ()=>clearInterval(interval)
 },[current.until,left>0])
 if(!stage)return null
 const change=(until:number,remaining:number)=>{
 N(Date.now());C(prev=>({...prev,[id]:{until,left:remaining}}))
 }
 const sec=Math.ceil(left/1000)
 return <section className="stageTimer" onClick={e=>e.stopPropagation()} style={{position:'fixed',width:'max-content',maxWidth:'95vw',top:1,right:'17vw',height:'min(3.3vw,38px)',boxSizing:'border-box',display:'flex',alignItems:'center',gap:5,borderRadius:14,background:left<60000?'#ad1736':'#201749',color:'white',padding:'1px 8px',fontSize:'clamp(10px,1.1vw,16px)',zIndex:4}}>
 {stage.name}<b style={{fontVariantNumeric:'tabular-nums'}}>{left?String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0'):'Hết giờ'}</b>
 <button disabled={!left} onClick={()=>current.until?change(0,Math.max(0,current.until-Date.now())):change(Date.now()+left,left)}>{current.until&&left?'Tạm dừng':left===full?'Bắt đầu':'Tiếp tục'}</button>
 <button onClick={()=>change(0,full)}>Đặt lại</button>
 </section>
}