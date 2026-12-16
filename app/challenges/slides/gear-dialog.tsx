"use client";
import {useEffect,useRef,useState} from "react";
import type {Item} from "./deck";
export type GearSettings={driver:number;driven:number;turns:number;animated:boolean};
const teeth=[12,24,36,48,60];
export const presetGear:GearSettings={driver:12,driven:36,turns:3,animated:true};
const gcd=(a:number,b:number):number=>b?gcd(b,a%b):a;
export function gearResult(s:GearSettings){
 const numerator=s.turns*s.driver,d=gcd(numerator,s.driven);
 return s.driven/d===1?String(numerator/d):numerator/d+"/"+s.driven/d;
}
export function buildGearDiagram(s:GearSettings):Pick<Item,"image"|"name"|"gearDiagram">{
 if(!teeth.includes(s.driver)||!teeth.includes(s.driven)||!Number.isInteger(s.turns)||s.turns<1||s.turns>12)throw Error("Chọn cỡ bánh và từ 1 đến 12 vòng.");
 const factor=158/(s.driver+s.driven),a=s.driver*factor,b=s.driven*factor,y=150,l=320-b,r=320+a;
 function gear(cx:number,n:number,rad:number,delta:number,fill:string,phase:number){
  const pairs:string[]=[];
  for(let i=0;i<n;i++)for(const [t,dr] of [[0,-4],[.26,4],[.64,4],[.88,-4]]){
   const ang=phase+Math.PI*2*(i+t)/n;
   pairs.push((cx+(rad+dr)*Math.cos(ang)).toFixed(2)+","+(y+(rad+dr)*Math.sin(ang)).toFixed(2));
  }
  // Slow ratios with higher output speed so the demonstration stays readable.
  const duration=Math.max(7.5,Math.abs(delta/360)*.34,s.turns*.6);
  const endTicks=Number(delta.toFixed(3));
  const anim=s.animated?`<animateTransform attributeName="transform" type="rotate" dur="${Math.max(duration,Math.abs(s.turns*s.driver/s.driven)*.34)}s" values="0 ${cx} ${y};0 ${cx} ${y};${endTicks} ${cx} ${y};${endTicks} ${cx} ${y}" keyTimes="0;.08;.9;1" repeatCount="indefinite"/>`:"";
  const fs=rad<44?13:20;
  return `<g>${anim}<polygon points="${pairs.join(" ")}" fill="${fill}" stroke="#17264a" stroke-width="2"/><circle cx="${cx}" cy="${y}" r="${rad*.78}" fill="none" stroke="#ffffff" stroke-opacity=".66" stroke-dasharray="4 6"/><path d="M${cx} ${y-rad*.87}V${y-rad*.53}" stroke="#ffd459" stroke-width="5" stroke-linecap="round"/><circle cx="${cx}" cy="${y}" r="${rad<44?7:12}" fill="#fafaff"/></g><text x="${cx}" y="${y+(rad<44?18:34)}" text-anchor="middle" font-family="Arial" font-size="${fs}" font-weight="700" fill="#ffffff">${n}T</text>`;
 }
 // Both gears share a single period, including the faster output gear.
 const duration=Math.max(8,s.turns*.6,(s.turns*s.driver/s.driven)*.34);
 const left=gear(l,s.driver,a,s.turns*360,"#006F64",0);
 const right=gear(r,s.driven,b,-s.turns*s.driver/s.driven*360,"#493AAD",Math.PI/s.driven);
 const fixed=(s:string)=>s.replace(/dur="[0-9.]+s"/g,`dur="${duration}s"`);
 const text=(x:number,yy:number,t:string,size:number,color:string)=>`<text x="${x}" y="${yy}" text-anchor="middle" fill="${color}" font-family="Arial" font-weight="700" font-size="${size}">${t}</text>`;
 const result=gearResult(s);
 const body=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" rx="24" fill="#F1F6FC"/><path d="M38 150h564" stroke="#CDD7E7" stroke-width="2" stroke-dasharray="5 8"/>${fixed(left)}${fixed(right)}<rect x="35" y="295" width="272" height="47" rx="12" fill="#DDF2EB"/><rect x="333" y="295" width="272" height="47" rx="12" fill="#E6E0F6"/>${text(171,326,s.turns+" vòng vào",24,"#006F64")}${text(469,326,result+" vòng ra",24,"#493AAD")}</svg>`;
 const bytes=new TextEncoder().encode(body);let binary="";for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return {image:"data:image/svg+xml;base64,"+btoa(binary),name:"Sơ đồ bánh răng "+s.driver+"T → "+s.driven+"T (lý tưởng)",gearDiagram:s};
}

export default function GearDialog({initial,onApply,onClose}:{initial?:GearSettings;onApply:(item:ReturnType<typeof buildGearDiagram>)=>void;onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null),[s,S]=useState(initial??presetGear);
 useEffect(()=>{const d=ref.current;d?.showModal();return ()=>d?.close();},[]);
 const set=(key:"driver"|"driven",v:string)=>S({...s,[key]:Number(v)});
 return <dialog ref={ref} className="app-form-dialog ss-lab-author" aria-labelledby="ss-gear-title" onCancel={e=>{e.preventDefault();onClose();}}>
 <form onSubmit={e=>{e.preventDefault();onApply(buildGearDiagram(s));}}>
 <header><h2 id="ss-gear-title">Tạo sơ đồ bánh răng</h2><button type="button" onClick={onClose} aria-label="Đóng">×</button></header>
 <label>Bánh chủ động<select value={s.driver} onChange={e=>set("driver",e.target.value)}>{teeth.map(n=><option key={n} value={n}>{n} răng</option>)}</select></label>
 <label>Bánh bị động<select value={s.driven} onChange={e=>set("driven",e.target.value)}>{teeth.map(n=><option key={n} value={n}>{n} răng</option>)}</select></label>
 <label>Số vòng trục vào<select value={s.turns} onChange={e=>S({...s,turns:Number(e.target.value)})}>{Array.from({length:12},(_,i)=>i+1).map(n=><option key={n}>{n}</option>)}</select></label>
 <label><input type="checkbox" checked={s.animated} onChange={e=>S({...s,animated:e.target.checked})}/> Hiển thị bánh răng quay</label>
 <p>Kết quả lý tưởng: <strong>{gearResult(s)} vòng ra</strong>. Hai bánh răng ngoài quay ngược chiều.</p>
 <footer><button type="button" onClick={()=>S({...s,driver:s.driven,driven:s.driver})}>Đổi hai bánh</button><button className="app-dialog-submit" type="submit">{initial?"Cập nhật sơ đồ":"Thêm sơ đồ"}</button></footer>
 </form></dialog>;
}
