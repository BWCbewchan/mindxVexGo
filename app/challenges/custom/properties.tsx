import {palette,spec,type Options} from './objects.js';
const names:Record<string,string>={red:'Đỏ',green:'Xanh lá',blue:'Xanh dương',black:'Đen',white:'Trắng',yellow:'Vàng'};
export default function Properties({kind,index,settings,change,apply,remove,copy}:{kind:string,index:number,settings:Options,change:(o:Options)=>void,apply:()=>void,remove:()=>void,copy:()=>void}){
 const cfg=spec(kind,index,settings);
 const solid=['post','wall','crate'].includes(kind);
 return <div className="properties">
 <div className="swatches">{Object.entries(palette).filter(([key])=>kind!=='disc'||['red','blue','green'].includes(key)).map(([key,color])=>
 <button key={key} title={names[key]} aria-label={names[key]} style={{background:color}} aria-pressed={cfg.color===key} onClick={()=>change({color:key})}/>)}</div>
 {kind==='crate'&&<div className="pair"><button aria-pressed={!settings.round} onClick={()=>change({round:false})}>Thùng kiện</button><button aria-pressed={!!settings.round} onClick={()=>change({round:true})}>Thùng phuy</button></div>}
 {([['size',cfg.shape?'Đường kính':'Rộng',cfg.width,.25,1],...cfg.shape?[]:[['depth','Dài',cfg.depth,.15,1]],...solid?[['height','Cao',cfg.height,.2,1.6]]:[]] as [string,string,number,number,number][]).map(([field,title,value,min,max])=>
 <label key={field}>{title} · {Math.round(value*100)} cm<input type="range" min={min} max={max} step=".01" value={value} onChange={e=>change({[field]:Number(e.target.value)})}/></label>)}
 {index>=0&&<><button onClick={apply}>Áp dụng cho tất cả cùng loại</button><div className="pair"><button onClick={copy}>Sao chép</button><button onClick={remove}>Xóa vật</button></div></>}
 </div>
}