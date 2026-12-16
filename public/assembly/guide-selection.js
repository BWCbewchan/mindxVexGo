import {stepKey} from './guide-editing.js';

// Keep selections attached to steps when the guide is reordered.
export function guideSelection(root,apply){
 const selected=new Set();
 let keys=[],anchor=null;
 const bar=document.createElement('div'),all=document.createElement('button'),count=document.createElement('span');
 bar.className='guide-selection';
 all.type='button';
 count.setAttribute('aria-live','polite');
 bar.append(count,all);
 const merge=document.createElement('button'),error=document.createElement('small');
 merge.type='button';merge.textContent='Gộp bước đã chọn';
 merge.title='Gộp vào bước đầu tiên đã chọn theo thứ tự hướng dẫn';
 error.setAttribute('role','status');
 const folder=document.createElement('button'),name=document.createElement('input');
 folder.type='button';folder.textContent='Tạo thư mục';
 name.placeholder='Tên nhóm';name.maxLength=60;name.setAttribute('aria-label','Tên nhóm bước');
 folder.onclick=()=>{
  const indices=keys.map((k,i)=>selected.has(k)?i:-1).filter(i=>i>=0);
  apply('folder',indices[0],indices,name.value.trim());
  if(!selected.size)name.value='';
 };
 const fold=document.createElement('button');
 fold.type='button';fold.textContent='Thu gọn tất cả';
 fold.onclick=()=>{
  const toggles=[...root.querySelectorAll('.guide-folder [aria-expanded]')];
  const open=toggles.some(t=>t.getAttribute('aria-expanded')==='true');
  for(const t of toggles)if(t.getAttribute('aria-expanded')===String(open))t.click();
 };
 if(apply){
  bar.append(fold,merge,name,folder,error);
  root.addEventListener('click',e=>{
   if(e.target.closest('.guide-folder'))updateFold();
  });
 }
 function updateFold(){
  fold.textContent=root.querySelector('.guide-folder [aria-expanded=true]')?'Thu gọn tất cả':'Mở rộng tất cả';
 }
 merge.onclick=()=>{
  const indices=keys.map((k,i)=>selected.has(k)?i:-1).filter(i=>i>=0);
  apply('merge',indices[0],indices);
 };
 function refresh(){
  updateFold();bar.hidden=keys.length<2&&!error.textContent;name.hidden=folder.hidden=merge.hidden=merge.disabled=selected.size<2;
  merge.textContent=selected.size>1?'Gộp '+selected.size+' bước vào bước '+(keys.findIndex(k=>selected.has(k))+1):'Gộp bước đã chọn';
  count.textContent=selected.size?'Đã chọn '+selected.size+' bước':'Chọn nhiều bước';
  all.textContent=selected.size?'Bỏ chọn':'Chọn tất cả';
  for(const input of root.querySelectorAll('.guide-select-step')){
   const i=keys.indexOf(input.dataset.key);
   input.checked=selected.has(input.dataset.key);
   input.setAttribute('aria-label','Chọn bước '+(i+1)+(apply?' để xoay hoặc gộp':' để xoay cùng'));
   input.closest('article,.pdf-page-tile').classList.toggle('guide-selected',input.checked);
  }
 }
 all.onclick=()=>{
  if(selected.size)selected.clear();else keys.forEach(k=>selected.add(k));
  anchor=null;refresh();
 };
 return {bar,refresh,report(msg){error.textContent=msg||'';if(!msg){selected.clear();anchor=null;}refresh();},
  update(steps){
   keys=steps.map(stepKey);
   for(const key of selected)if(!keys.includes(key))selected.delete(key);
   if(!keys.includes(anchor))anchor=null;
  },
  box(key){
   const input=document.createElement('input');
   input.type='checkbox';input.className='guide-select-step';input.dataset.key=key;
   input.title='Chọn bước này. Giữ Shift khi chọn bước cuối để chọn cả dãy.';
   input.onclick=e=>{
    e.stopPropagation();
    const i=keys.indexOf(key),j=e.shiftKey&&anchor!==null?keys.indexOf(anchor):i;
    for(const k of keys.slice(Math.min(i,j),Math.max(i,j)+1)){
     if(input.checked)selected.add(k);else selected.delete(k);
    }
    anchor=key;refresh();
   };
   return input;
  },
  targets(key){return selected.has(key)?[...selected]:[key];}
 };
}

export function copyGuideDirection(prefs,steps,keys,source,frame,camera){
 if(!camera||!keys?.length)return;
 const targets=new Set(keys);
 for(const step of steps){
  const key=stepKey(step);
  if(key===source||!targets.has(key))continue;
  if(!Object.hasOwn(prefs.steps,key))Object.defineProperty(prefs.steps,key,{
   value:{},enumerable:true,writable:true,configurable:true
  });
  const entry=prefs.steps[key]??={};
  const page=entry.page??={};
  const frames=page.frames??={};
  const view=frames[frame]??={};
  const zoom=view.camera?.zoom??step.page?.frames?.[frame]?.camera?.zoom??step.camera?.zoom??1;
  view.camera={direction:[...camera.direction],up:[...camera.up],zoom};
 }
}
