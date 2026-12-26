(function(){
 'use strict';

 const STYLE_PROPS=[
  'fill','stroke','stroke-width','font-size','font-family',
  'font-weight','text-anchor','visibility','display','opacity'
 ];
 const FILTERS=[
  {id:'all',label:'Tất cả'},
  {id:'brain',label:'Có Brain'},
  {id:'student',label:'Có học viên'},
  {id:'running',label:'Đang chạy'}
 ];

 let rootEl=null;
 let gridEl=null;
 let countEl=null;
 let filterBarEl=null;
 let densityBtns=null;
 let opts=null;
 let opened=false;
 let filter='all';
 let dense=false;
 let timer=null;
 let keyBound=false;
 let lastFocus=null;

 const cache=new WeakMap();
 const cardMap=new WeakMap();

 function getBays(){
  try{return (opts?.getBays?.()||[]).filter(Boolean)}
  catch{return []}
 }

 function getActiveIframe(b){
  return (b.paired&&b.room)?b.room.querySelector('iframe'):b.frame;
 }

 function getStudio(iframe){
  try{return iframe?.contentWindow?.brainBay||null}
  catch{return null}
 }

 function isRunning(b,studio){
  try{
   if(studio?.running?.())return true;
   if(b.frame&&b.frame.contentWindow?.brainBay?.running?.())return true;
  }catch{}
  return false;
 }

 function getAlertText(b){
  try{return b.chip?.querySelector('em')?.textContent?.trim()||''}
  catch{return ''}
 }

 function countBlocks(draft){
  if(!draft||typeof draft!=='string')return 0;
  try{
   const data=JSON.parse(draft);
   if(!data?.workspace)return 0;
   const xml=new DOMParser().parseFromString(data.workspace,'application/xml');
   return xml.querySelectorAll('block').length;
  }catch{
   return 0;
  }
 }

 function renderBlocksSnapshot(b,iframe,studio){
  const win=iframe?.contentWindow;
  if(!win||!studio?.canvas)return {empty:true,reason:'Đang tải Studio…'};
  let root,bounds;
  try{
   root=studio.canvas();
   if(!root||typeof root.getBBox!=='function')return {empty:true,reason:'Chưa có khối lệnh · Bấm để mở Studio'};
   bounds=root.getBBox();
  }catch{
   return {empty:true,reason:'Chưa có khối lệnh · Bấm để mở Studio'};
  }
  if(!bounds||bounds.width<=0||bounds.height<=0){
   return {empty:true,reason:'Chưa có khối lệnh · Bấm để mở Studio'};
  }
  try{
   const pad=20;
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('xmlns','http://www.w3.org/2000/svg');
   svg.setAttribute('viewBox',[bounds.x-pad,bounds.y-pad,bounds.width+pad*2,bounds.height+pad*2].join(' '));
   const copy=root.cloneNode(true);
   copy.removeAttribute('transform');
   const srcNodes=root.querySelectorAll('*');
   const dstNodes=copy.querySelectorAll('*');
   for(let i=0;i<dstNodes.length&&i<srcNodes.length;i++){
    const style=win.getComputedStyle(srcNodes[i]);
    const el=dstNodes[i];
    for(let j=0;j<STYLE_PROPS.length;j++){
     const prop=STYLE_PROPS[j];
     const val=style.getPropertyValue(prop);
     if(val)el.style.setProperty(prop,val);
    }
   }
   copy.querySelectorAll('foreignObject,script,image,use,a').forEach(el=>el.remove());
   svg.append(copy);
   const xml=new XMLSerializer().serializeToString(svg);
   const src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml);
   return {empty:false,src};
  }catch{
   return {empty:true,reason:'Không dựng được xem trước · Bấm để mở Studio'};
  }
 }

 function createEmptyStage(text){
  const wrap=document.createElement('div');
  wrap.className='ov-empty';
  wrap.innerHTML='<span class="ov-empty-icon" aria-hidden="true">❖</span><span></span>';
  wrap.lastElementChild.textContent=text||'Chưa có khối lệnh · Bấm để mở Studio';
  return wrap;
 }

 function buildCard(b){
  const card=document.createElement('div');
  card.className='ov-card';
  card.setAttribute('role','button');
  card.tabIndex=0;
  card.dataset.bay=String(b.n);

  const head=document.createElement('div');
  head.className='ov-head';

  const title=document.createElement('div');
  title.className='ov-title';
  const name=document.createElement('strong');
  name.className='ov-name';
  name.textContent=b.label||('Nhóm '+b.n);
  name.title='Bấm để sửa tên nhóm';
  name.tabIndex=0;
  function startInlineEdit(e){
   e.stopPropagation();
   if(title.querySelector('.ov-name-input'))return;
   const input=document.createElement('input');
   input.type='text';
   input.className='ov-name-input';
   input.maxLength=32;
   input.value=b.customName||b.label||('Nhóm '+b.n);
   input.placeholder='Nhóm '+b.n;
   input.setAttribute('aria-label','Đổi tên nhóm');
   let done=false;
   const finish=commit=>{
    if(done)return;
    done=true;
    const val=input.value;
    input.replaceWith(name);
    if(commit&&typeof opts?.onRename==='function'){
     opts.onRename(b,val);
     sync();
    }
   };
   input.addEventListener('click',ev=>ev.stopPropagation());
   input.addEventListener('pointerdown',ev=>ev.stopPropagation());
   input.addEventListener('keydown',ev=>{
    ev.stopPropagation();
    if(ev.key==='Enter'){ev.preventDefault();finish(true)}
    else if(ev.key==='Escape'){ev.preventDefault();finish(false);name.focus()}
   });
   input.addEventListener('blur',()=>finish(true));
   name.replaceWith(input);
   input.focus();
   input.select();
  }
  name.addEventListener('click',startInlineEdit);
  name.addEventListener('keydown',e=>{
   if(e.key==='Enter'||e.key==='F2'){e.preventDefault();startInlineEdit(e)}
  });
  title.append(name);
  if(b.n>=1&&b.n<=9){
   const kbd=document.createElement('kbd');
   kbd.className='ov-key';
   kbd.textContent=String(b.n);
   kbd.title='Nhấn phím '+b.n+' để mở nhanh';
   title.append(kbd);
  }

  const pills=document.createElement('div');
  pills.className='ov-pills';

  const stopBtn=document.createElement('button');
  stopBtn.type='button';
  stopBtn.className='ov-stop';
  stopBtn.textContent='■ Dừng';
  stopBtn.title='Dừng robot Nhóm '+b.n;
  stopBtn.addEventListener('click',e=>{
   e.stopPropagation();
   opts?.onStop?.(b);
   sync();
  });

  const removeBtn=document.createElement('button');
  removeBtn.type='button';
  removeBtn.className='ov-remove';
  removeBtn.textContent='✕';
  removeBtn.title='Xóa Nhóm '+b.n;
  removeBtn.setAttribute('aria-label','Xóa Nhóm '+b.n);
  removeBtn.addEventListener('click',e=>{
   e.stopPropagation();
   opts?.onRemove?.(b);
  });

  head.append(title,pills,stopBtn,removeBtn);

  const stage=document.createElement('div');
  stage.className='ov-stage';
  stage.append(createEmptyStage('Đang tải khối lệnh…'));

  const foot=document.createElement('div');
  foot.className='ov-foot';

  const blocksBadge=document.createElement('span');
  blocksBadge.className='ov-blocks';
  blocksBadge.textContent='0 khối lệnh';

  const statusText=document.createElement('span');
  statusText.className='ov-status';

  const hint=document.createElement('span');
  hint.className='ov-hint';
  hint.textContent='Mở chỉnh sửa →';

  foot.append(blocksBadge,statusText,hint);
  card.append(head,stage,foot);

  const activate=()=>{
   opts?.onSelect?.(b);
   close();
  };
  card.addEventListener('click',e=>{
   if(e.target.closest('button,input,.ov-name'))return;
   activate();
  });
  card.addEventListener('keydown',e=>{
   if(e.target!==card)return;
   if(e.key==='Enter'||e.key===' '){
    e.preventDefault();
    activate();
   }
  });

  const refs={card,name,pills,stopBtn,removeBtn,stage,blocksBadge,statusText};
  cardMap.set(b,refs);
  return refs;
 }

 function updatePills(pillsEl,b,running,alertText){
  pillsEl.replaceChildren();

  const brainPill=document.createElement('span');
  brainPill.className='ov-pill '+(b.connected?'ov-pill-brain':'ov-pill-muted');
  brainPill.textContent=b.connected?'Brain':'Chưa ghép';
  pillsEl.append(brainPill);

  if(b.online){
   const stPill=document.createElement('span');
   stPill.className='ov-pill ov-pill-student';
   stPill.textContent='Học viên';
   pillsEl.append(stPill);
  }else if(b.paired){
   const stPill=document.createElement('span');
   stPill.className='ov-pill ov-pill-wait';
   stPill.textContent='Đã quét QR';
   pillsEl.append(stPill);
  }

  if(running){
   const runPill=document.createElement('span');
   runPill.className='ov-pill ov-pill-run';
   runPill.textContent='Đang chạy';
   pillsEl.append(runPill);
  }

  if(alertText){
   const alertPill=document.createElement('span');
   alertPill.className='ov-pill ov-pill-alert';
   alertPill.textContent=alertText;
   pillsEl.append(alertPill);
  }
 }

 function updateCard(b,canRemove){
  const refs=cardMap.get(b)||buildCard(b);
  const label=b.label||('Nhóm '+b.n);
  if(refs.name.textContent!==label)refs.name.textContent=label;
  if(refs.stopBtn)refs.stopBtn.title='Dừng robot '+label;
  if(refs.removeBtn){
   refs.removeBtn.hidden=!canRemove;
   refs.removeBtn.title='Xóa '+label;
   refs.removeBtn.setAttribute('aria-label','Xóa '+label);
  }
  const iframe=getActiveIframe(b);
  const studio=getStudio(iframe);
  const active=!!b.row?.classList.contains('active');
  const online=!!b.connected;
  const student=!!b.online;
  const running=isRunning(b,studio);
  const alertText=getAlertText(b);

  refs.card.classList.toggle('active',active);
  refs.card.classList.toggle('online',online);
  refs.card.classList.toggle('student',student);
  refs.card.classList.toggle('running',running);
  refs.card.setAttribute('aria-label','Mở chỉnh sửa '+label);

  updatePills(refs.pills,b,running,alertText);

  let draft=null;
  let hasCanvas=false;
  try{
   hasCanvas=!!studio?.canvas?.();
   if(typeof studio?.draft==='function')draft=studio.draft();
  }catch{}

  const prev=cache.get(b);
  const needRender=!prev||prev.iframe!==iframe||prev.draft!==draft||(!prev.rendered&&hasCanvas);

  if(needRender){
   const blockCount=countBlocks(draft);
   refs.blocksBadge.textContent=blockCount+' khối lệnh';
   const snap=renderBlocksSnapshot(b,iframe,studio);
   if(snap.empty){
    refs.stage.replaceChildren(createEmptyStage(snap.reason));
   }else{
    const img=new Image();
    img.className='ov-preview';
    img.alt='Khối lệnh Nhóm '+b.n;
    img.decoding='async';
    img.src=snap.src;
    refs.stage.replaceChildren(img);
   }
   cache.set(b,{draft,iframe,rendered:hasCanvas,blockCount});
  }

  const status=b.network||(b.connected?'Brain đã kết nối':(b.note||'Chưa kết nối Brain'));
  refs.statusText.textContent=status;
  refs.statusText.title=status;

  return {card:refs.card,online,student,running};
 }

 function matchesFilter(info){
  if(filter==='brain')return info.online;
  if(filter==='student')return info.student;
  if(filter==='running')return info.running;
  return true;
 }

 function sync(){
  if(!rootEl||!opened)return;
  const bays=getBays();
  let brainCount=0,studentCount=0,runningCount=0;
  const visibleCards=[];

  const canRemove=bays.length>1;
  for(const b of bays){
   const info=updateCard(b,canRemove);
   if(info.online)brainCount++;
   if(info.student)studentCount++;
   if(info.running)runningCount++;
   if(matchesFilter(info))visibleCards.push(info.card);
  }

  if(countEl){
   const parts=[bays.length+' nhóm',brainCount+' Brain',studentCount+' học viên'];
   if(runningCount)parts.push(runningCount+' đang chạy');
   countEl.textContent=parts.join(' · ');
  }

  if(filterBarEl){
   const counts={all:bays.length,brain:brainCount,student:studentCount,running:runningCount};
   for(const btn of filterBarEl.querySelectorAll('button[data-filter]')){
    const id=btn.dataset.filter;
    btn.setAttribute('aria-pressed',String(id===filter));
    const badge=btn.querySelector('em');
    if(badge)badge.textContent=String(counts[id]??0);
   }
  }

  if(visibleCards.length){
   gridEl.replaceChildren(...visibleCards);
  }else{
   const empty=document.createElement('div');
   empty.className='ov-grid-empty';
   if(!bays.length){
    empty.innerHTML='<p>Chưa có nhóm nào trong lớp.</p>';
    const add=document.createElement('button');
    add.type='button';
    add.className='ov-btn ov-btn-primary';
    add.textContent='+ Thêm Brain';
    add.onclick=()=>{opts?.onAdd?.();sync()};
    empty.append(add);
   }else{
    empty.innerHTML='<p>Không có nhóm nào khớp bộ lọc hiện tại.</p>';
    const reset=document.createElement('button');
    reset.type='button';
    reset.className='ov-btn';
    reset.textContent='Xem tất cả nhóm';
    reset.onclick=()=>{filter='all';sync()};
    empty.append(reset);
   }
   gridEl.replaceChildren(empty);
  }
 }

 function setDense(isDense){
  dense=!!isDense;
  gridEl?.classList.toggle('compact',dense);
  if(densityBtns){
   densityBtns.normal.setAttribute('aria-pressed',String(!dense));
   densityBtns.compact.setAttribute('aria-pressed',String(dense));
  }
 }

 function updateToggleBtn(){
  const btn=opts?.toggleBtn;
  if(!btn)return;
  btn.setAttribute('aria-pressed',String(opened));
  btn.classList.toggle('ov-active',opened);
 }

 function open(){
  if(!rootEl||opened)return;
  opened=true;
  lastFocus=document.activeElement;
  rootEl.hidden=false;
  rootEl.classList.remove('ov-leaving');
  updateToggleBtn();
  sync();
  clearInterval(timer);
  timer=setInterval(sync,1000);
 }

 function close(){
  if(!rootEl||!opened)return;
  opened=false;
  clearInterval(timer);
  timer=null;
  rootEl.hidden=true;
  updateToggleBtn();
  if(rootEl.contains(document.activeElement)){
   const target=opts?.toggleBtn||lastFocus;
   if(target&&typeof target.focus==='function')target.focus();
  }
 }

 function toggle(){
  if(opened)close();
  else open();
 }

 function isOpen(){
  return opened;
 }

 function onKeyDown(e){
  const key=e.key;
  const lower=key?.toLowerCase();
  const isO=lower==='o'||e.code==='KeyO';
  if(isO&&((e.altKey&&!e.ctrlKey&&!e.metaKey)||(e.ctrlKey&&e.shiftKey&&!e.altKey&&!e.metaKey))){
   e.preventDefault();
   toggle();
   return;
  }
  if(!opened)return;
  if(document.querySelector('dialog[open]'))return;

  if(key==='Escape'){
   e.preventDefault();
   e.stopImmediatePropagation();
   close();
   return;
  }

  const tag=document.activeElement?.tagName;
  if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||document.activeElement?.isContentEditable)return;

  if(!e.ctrlKey&&!e.altKey&&!e.metaKey&&/^[1-9]$/.test(key)){
   const num=Number(key);
   const bays=getBays();
   const target=bays.find(b=>b.n===num)||bays[num-1];
   if(target){
    e.preventDefault();
    opts?.onSelect?.(target);
    close();
   }
  }
 }

 function init(config){
  opts=config||{};
  const container=opts.container||document.querySelector('main')||document.body;

  if(rootEl&&rootEl.parentNode)rootEl.remove();

  rootEl=document.createElement('div');
  rootEl.id='overview';
  rootEl.hidden=true;
  rootEl.setAttribute('role','region');
  rootEl.setAttribute('aria-label','Tổng quan các nhóm');

  const bar=document.createElement('div');
  bar.className='ov-bar';

  const heading=document.createElement('div');
  heading.className='ov-heading';
  const title=document.createElement('h2');
  title.textContent='Tổng quan các nhóm';
  countEl=document.createElement('span');
  countEl.className='ov-count';
  countEl.textContent='0 nhóm · 0 Brain · 0 học viên';
  heading.append(title,countEl);

  filterBarEl=document.createElement('div');
  filterBarEl.className='ov-filters';
  filterBarEl.setAttribute('role','group');
  filterBarEl.setAttribute('aria-label','Lọc nhóm');
  for(const f of FILTERS){
   const btn=document.createElement('button');
   btn.type='button';
   btn.className='ov-filter';
   btn.dataset.filter=f.id;
   btn.setAttribute('aria-pressed',String(f.id===filter));
   btn.innerHTML='<span></span><em>0</em>';
   btn.firstElementChild.textContent=f.label;
   btn.onclick=()=>{filter=f.id;sync()};
   filterBarEl.append(btn);
  }

  const controls=document.createElement('div');
  controls.className='ov-controls';

  const density=document.createElement('div');
  density.className='ov-density';
  density.setAttribute('role','group');
  density.setAttribute('aria-label','Mật độ hiển thị');
  const normalBtn=document.createElement('button');
  normalBtn.type='button';
  normalBtn.textContent='Vừa';
  normalBtn.setAttribute('aria-pressed','true');
  normalBtn.onclick=()=>setDense(false);
  const compactBtn=document.createElement('button');
  compactBtn.type='button';
  compactBtn.textContent='Gọn';
  compactBtn.setAttribute('aria-pressed','false');
  compactBtn.onclick=()=>setDense(true);
  density.append(normalBtn,compactBtn);
  densityBtns={normal:normalBtn,compact:compactBtn};

  const addBtn=document.createElement('button');
  addBtn.type='button';
  addBtn.className='ov-btn ov-btn-primary';
  addBtn.textContent='+ Thêm Brain';
  addBtn.onclick=()=>{opts?.onAdd?.();sync()};

  const closeBtn=document.createElement('button');
  closeBtn.type='button';
  closeBtn.className='ov-btn ov-btn-close';
  closeBtn.textContent='Đóng (Esc)';
  closeBtn.onclick=()=>close();

  controls.append(density,addBtn,closeBtn);
  bar.append(heading,filterBarEl,controls);

  const body=document.createElement('div');
  body.className='ov-body';
  gridEl=document.createElement('div');
  gridEl.className='ov-grid';
  body.append(gridEl);

  rootEl.append(bar,body);
  container.append(rootEl);

  if(!keyBound){
   document.addEventListener('keydown',onKeyDown,true);
   keyBound=true;
  }

  updateToggleBtn();
 }

 window.brainOverview={init,open,close,toggle,isOpen,sync};
})();
