import {partPreviewSrc} from './part-preview.js';
import {croppedPartThumbnail} from './part-thumbnail.js';

export function partTools(steps,index,apply){
 const panel=document.createElement('details');
 panel.className='guide-part-tools';
 const add=(tag,text,parent=panel)=>{
  const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
 };
 add('summary','Tách bước');
 const list=add('div',''),choices=[];
 for(const [i,p] of steps[index].added.entries()){
  const label=add('label','',list),box=add('input','',label);
  box.type='checkbox';box.value=p.id;choices.push(box);
  const part=steps[index].parts.find(item=>item.id===p.id);
  const xyz=part?.position?.map(v=>Number(v.toFixed(1))).join(', ');
  label.title=xyz?'XYZ ('+xyz+')':p.id;
  box.setAttribute('aria-label',(p.name||p.sku)+' '+(i+1)+' · '+label.title);
  const img=add('img','',label);
  img.alt='';img.loading='lazy';img.draggable=false;
  img.onload=async()=>{
   img.onload=null;
   const clean=await croppedPartThumbnail(img);
   if(img.isConnected&&clean)img.src=clean;
  };
  img.src=partPreviewSrc('vexiq',p.sku);
  add('span',String(i+1),label);
 }
 const chosen=()=>choices.filter(b=>b.checked).map(b=>b.value);
 const split=add('button','Tách thành bước mới');
 split.type='button';split.disabled=true;
 split.onclick=()=>apply('split',index,chosen());
 const hint=add('small',choices.length===1?'Cần ít nhất 2 linh kiện để tách bước.':'Chọn linh kiện để tách sang bước mới phía sau.');
 list.onchange=()=>{
  const n=chosen().length;
  split.disabled=!n||n===choices.length;
  hint.textContent=n===choices.length?'Giữ lại ít nhất 1 linh kiện ở bước này.':'Chọn linh kiện để tách sang bước mới phía sau.';
 };
 return panel;
}
