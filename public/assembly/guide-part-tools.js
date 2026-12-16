import {partPreviewSrc} from './part-preview.js';
import {croppedPartThumbnail} from './part-thumbnail.js';

export function partTools(steps,index,apply){
 const panel=document.createElement('details');
 panel.className='guide-part-tools';
 const add=(tag,text,parent=panel)=>{
  const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
 };
 add('summary','Tách bước / Chuyển linh kiện');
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
 const select=add('select','');
 select.setAttribute('aria-label','Bước nhận linh kiện');
 function populate(){
  if(select.length)return;
  steps.forEach((s,i)=>{
   if(i!==index&&s.scope===steps[index].scope)add('option','Đến bước '+(i+1),select).value=i;
  });
  sync();
  if(!select.length)hint.textContent='Tách một phần linh kiện để tạo bước mới trong cụm này.';
 }
 panel.ontoggle=()=>{if(panel.open)populate();};
 const move=add('button','Chuyển linh kiện');
 move.type='button';move.disabled=!select.length;
 move.onclick=()=>apply('move',index,chosen(),Number(select.value));
 const hint=add('small','Chọn linh kiện để tách hoặc chuyển. Chuyển hết sẽ xóa bước trống.');
 function sync(){
  const n=chosen().length;
  split.disabled=!n||n===choices.length;
  move.disabled=!n||!select.length;
  if(select.length)hint.textContent=choices.length===1?'Chỉ có 1 linh kiện. Chuyển linh kiện sẽ xóa bước này.':n===choices.length?'Để tách, hãy giữ lại ít nhất 1 linh kiện. Chuyển hết sẽ xóa bước này.':'Chọn linh kiện để tách sang bước mới phía sau hoặc chuyển tới bước khác.';
 }
 list.onchange=sync;
 return panel;
}
