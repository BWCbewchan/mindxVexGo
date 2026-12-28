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
 let simControls=null;
 let ctxMenu=null;
 let multiMode=false;
 let bulkBarEl=null;
 let selectModeBtn=null;
 let lockAllBtn=null;
 let qrWallBtn=null;
 let monitorAllBtn=null;
 const selectedBays=new Set();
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
  if(!b.frameLoaded)b.ensureFrame?.();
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
  const checkBadge=document.createElement('span');
  checkBadge.className='ov-check';
  checkBadge.setAttribute('aria-hidden','true');
  title.prepend(checkBadge);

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

  const runBtn=document.createElement('button');
  runBtn.type='button';
  runBtn.className='ov-run';
  runBtn.textContent='▶';
  runBtn.title='Chạy Nhóm '+b.n;
  runBtn.setAttribute('aria-label','Chạy Nhóm '+b.n);
  runBtn.addEventListener('click',e=>{
   e.stopPropagation();
   opts?.onAction?.(b,'run');
   sync();
  });

  const stopBtn=document.createElement('button');
  stopBtn.type='button';
  stopBtn.className='ov-stop';
  stopBtn.textContent='■';
  stopBtn.title='Dừng robot Nhóm '+b.n;
  stopBtn.setAttribute('aria-label','Dừng robot Nhóm '+b.n);
  stopBtn.addEventListener('click',e=>{
   e.stopPropagation();
   opts?.onStop?.(b);
   sync();
  });

  const lockBtn=document.createElement('button');
  lockBtn.type='button';
  lockBtn.className='ov-lock-btn';
  lockBtn.textContent='🔓';
  lockBtn.title='Khóa / Mở khóa màn hình Nhóm '+b.n;
  lockBtn.setAttribute('aria-label','Khóa màn hình Nhóm '+b.n);
  lockBtn.addEventListener('click',e=>{
   e.stopPropagation();
   opts?.onLock?.([b],!b.locked);
   sync();
  });

  const moreBtn=document.createElement('button');
  moreBtn.type='button';
  moreBtn.className='ov-more';
  moreBtn.textContent='⋮';
  moreBtn.title='Menu thao tác (hoặc chuột phải vào thẻ)';
  moreBtn.setAttribute('aria-label','Menu thao tác '+b.label);
  moreBtn.addEventListener('click',e=>{
   e.stopPropagation();
   const r=moreBtn.getBoundingClientRect();
   openContextMenu(b,r.right,r.bottom+4,startInlineEdit);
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

  head.append(title,pills,runBtn,stopBtn,lockBtn,moreBtn,removeBtn);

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
   closeContextMenu();
   if(multiMode||e.ctrlKey||e.metaKey){
    if(selectedBays.has(b))selectedBays.delete(b);
    else selectedBays.add(b);
    if(selectedBays.size)multiMode=true;
    sync();
    return;
   }
   activate();
  });
  card.addEventListener('contextmenu',e=>{
   if(e.target.closest('input'))return;
   e.preventDefault();
   e.stopPropagation();
   openContextMenu(b,e.clientX,e.clientY,startInlineEdit);
  });
  card.addEventListener('keydown',e=>{
   if(e.target!==card)return;
   if(e.key==='Enter'||e.key===' '){
    e.preventDefault();
    activate();
   }
  });

  const refs={card,name,runBtn,lockBtn,moreBtn,pills,stopBtn,removeBtn,stage,blocksBadge,statusText,startInlineEdit};
  cardMap.set(b,refs);
  return refs;
 }

 function updatePills(pillsEl,b,running,alertText){
  pillsEl.replaceChildren();

  const brainPill=document.createElement('span');
  brainPill.className='ov-pill '+(b.connected?'ov-pill-brain':'ov-pill-muted');
  brainPill.textContent=b.connected?'Brain':'Chưa ghép';
  pillsEl.append(brainPill);

  if(b.studentState==='away'){
   const awayPill=document.createElement('span');
   awayPill.className='ov-pill ov-pill-away';
   awayPill.textContent='⚠ Mất học viên';
   awayPill.title='Học viên vừa chuyển tab, đổi cửa sổ hoặc tắt màn hình';
   pillsEl.append(awayPill);
  }else if(b.online){
   const stPill=document.createElement('span');
   stPill.className='ov-pill ov-pill-student';
   stPill.textContent='Học viên';
   pillsEl.append(stPill);
  }else if(b.paired){
   const stPill=document.createElement('span');
   stPill.className='ov-pill '+(b.seen?'ov-pill-away':'ov-pill-wait');
   stPill.textContent=b.seen?'⚠ Mất học viên':'Đã quét QR';
   pillsEl.append(stPill);
  }

  if(b.locked){
   const lockPill=document.createElement('span');
   lockPill.className='ov-pill ov-pill-lock';
   lockPill.textContent='🔒 Chỉ xem';
   pillsEl.append(lockPill);
  }

  const cast=opts?.getScreenCastState?.();
  if(cast?.active&&cast.isTargeted?.(b)){
   const st=cast.getBayState?.(b);
   const screenPill=document.createElement('span');
   screenPill.className='ov-pill ov-pill-screen'+(st==='watching'?' is-watching':'');
   screenPill.textContent=st==='watching'?'🔴 Đang xem màn hình thầy':'⏳ Đang nối video…';
   pillsEl.append(screenPill);
  }

  if(b.monitorWanted){
   const monPill=document.createElement('span');
   if(b.monitorFrame?.unsupported){
    monPill.className='ov-pill ov-pill-warn';
    monPill.textContent='⚠ Máy không hỗ trợ share';
   }else if(b.monitorFrame?.thumb){
    monPill.className='ov-pill ov-pill-mon';
    monPill.textContent='📡 LIVE 1.5 FPS';
   }else{
    monPill.className='ov-pill ov-pill-wait';
    monPill.textContent='📡 Chờ HV đồng ý';
   }
   pillsEl.append(monPill);
  }

  if(b.slide?.url){
   const slidePill=document.createElement('span');
   const following=!!b.slide.follow;
   slidePill.className='ov-pill '+(following?'ov-pill-follow':'ov-pill-slide');
   const fPage=Math.max(0,Number(b.slideProgress?.page)||Number(b.slide.page)||0);
   slidePill.textContent=following?(fPage>0?('👁 Theo thầy · Trang '+fPage):'👁 Theo thầy'):'📑 Đang xem Slide';
   slidePill.title=(following?'Đang khóa theo màn hình giáo viên · ':'')+(b.slide.title||b.slide.url);
   pillsEl.append(slidePill);
  }else if(b.simMode==='virtual'){
   const simPill=document.createElement('span');
   simPill.className='ov-pill ov-pill-sim';
   const mName=window.brainVirtualMap?.mapName?.(b.simMap);
   simPill.textContent=mName?('Ảo · '+mName):'Mô hình ảo';
   simPill.title=simPill.textContent;
   pillsEl.append(simPill);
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
  if(refs.runBtn)refs.runBtn.title=(b.simMode==='virtual'?'Chạy mô hình ảo ':'Chạy ')+label;
  if(refs.stopBtn)refs.stopBtn.title='Dừng robot '+label;
  if(refs.lockBtn){
   refs.lockBtn.textContent=b.locked?'🔒':'🔓';
   refs.lockBtn.setAttribute('aria-pressed',String(!!b.locked));
   refs.lockBtn.title=b.locked?('Mở khóa màn hình '+label):('Khóa màn hình (chỉ xem) '+label);
  }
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

  const away=!!(b.studentState==='away'||(b.seen&&!b.online));
  const isSlide=!!b.slide?.url;
  const castState=opts?.getScreenCastState?.();
  const isScreenCast=!!(castState?.active&&castState.isTargeted?.(b));
  if(refs.runBtn){
   refs.runBtn.disabled=isSlide||isScreenCast;
   refs.runBtn.title=isScreenCast?'Đang chiếu màn hình giáo viên':isSlide?'Đang ở chế độ xem Slide':((b.simMode==='virtual'?'Chạy mô hình ảo ':'Chạy ')+label);
  }
  const isFollow=isSlide&&!!b.slide.follow;
  const hasMonThumb=!!(b.monitorWanted&&typeof b.monitorFrame?.thumb==='string'&&b.monitorFrame.thumb.startsWith('data:image/'));
  refs.card.classList.toggle('active',active);
  refs.card.classList.toggle('online',online);
  refs.card.classList.toggle('student',student);
  refs.card.classList.toggle('running',running);
  refs.card.classList.toggle('locked',!!b.locked);
  refs.card.classList.toggle('away',away);
  refs.card.classList.toggle('slide-mode',isSlide&&!hasMonThumb);
  refs.card.classList.toggle('slide-following',isFollow&&!hasMonThumb);
  refs.card.classList.toggle('mon-live',hasMonThumb);
  refs.card.classList.toggle('selected',selectedBays.has(b));
  refs.card.setAttribute('aria-label',(hasMonThumb?'Xem màn hình ':isSlide?'Mở slide ':'Mở chỉnh sửa ')+label);

  updatePills(refs.pills,b,running,alertText);

  const prev=cache.get(b);
  if(hasMonThumb){
   const mf=b.monitorFrame;
   const monKey=(mf.seq||0)+'|'+(mf.at||0)+'|'+mf.thumb.length+':'+mf.thumb.slice(-16);
   if(prev?.monKey!==monKey){
    let dom=prev?.monDom;
    if(!dom||!refs.stage.contains(dom.wrap)){
     const wrap=document.createElement('div');
     wrap.className='ov-mon-stage';
     const img=new Image();
     img.className='ov-mon-img';
     img.alt='Màn hình học viên '+label;
     img.decoding='async';
     const hud=document.createElement('div');
     hud.className='ov-mon-hud';
     const tag=document.createElement('span');
     tag.className='ov-mon-tag';
     tag.textContent='🟢 LIVE · 1.5 FPS';
     const zoomBtn=document.createElement('button');
     zoomBtn.type='button';
     zoomBtn.className='ov-mon-zoom';
     zoomBtn.textContent='🔍 Phóng to';
     zoomBtn.title='Phóng to màn hình học viên';
     zoomBtn.addEventListener('click',e=>{
      e.stopPropagation();
      opts?.onPreviewMonitor?.(b);
     });
     hud.append(tag,zoomBtn);
     wrap.append(img,hud);
     refs.stage.replaceChildren(wrap);
     dom={wrap,img,hud,tag,zoomBtn};
    }
    if(dom.img.src!==mf.thumb)dom.img.src=mf.thumb;
    refs.blocksBadge.textContent='🟢 Đang xem màn hình';
    cache.set(b,{monKey,monDom:dom});
   }
  }else if(isSlide){
   const prog=b.slideProgress||null;
   const teacherPage=Math.max(0,Number(b.slide.page)||0);
   const page=Math.max(0,Number(prog?.page)||0);
   const shownPage=page||(isFollow?teacherPage:0);
   const total=Math.max(0,Number(prog?.total)||0);
   const rawPct=Number(prog?.percent);
   const percent=total>0?Math.max(0,Math.min(100,Number.isFinite(rawPct)?Math.round(rawPct):Math.round((shownPage/total)*100))):0;
   const thumb=(typeof prog?.thumb==='string'&&prog.thumb.startsWith('data:image/'))?prog.thumb:'';
   const scrollBucket=Math.round((Number(prog?.scrollRatio)||0)*200);
   const seq=Number(prog?.seq)||0;
   const isLive=!!(b.online&&prog);
   const slideTitle=b.slide.title||window.brainSlide?.deriveTitle?.(b.slide.url)||b.slide.url;
   const monState=b.monitorWanted?(b.monitorFrame?.unsupported?'unsupported':'waiting'):'off';
   const slideKey=b.slide.url+'|'+slideTitle+'|'+(b.online?1:0)+'|'+(isFollow?1:0)+'|'+teacherPage+'|'+page+'|'+total+'|'+percent+'|'+scrollBucket+'|'+seq+'|'+(isLive?1:0)+'|'+monState+'|'+(thumb?(thumb.length+':'+thumb.slice(-16)):0);
   if(prev?.slideKey!==slideKey){
    let dom=prev?.slideDom;
    if(!dom||!refs.stage.contains(dom.wrap)){
     const wrap=document.createElement('div');
     wrap.className='ov-slide-stage';
     const hud=document.createElement('div');
     hud.className='ov-slide-hud';
     const meta=document.createElement('div');
     meta.className='ov-slide-meta';
     const metaLeft=document.createElement('span');
     metaLeft.className='ov-slide-meta-left';
     const liveDot=document.createElement('span');
     liveDot.className='ov-slide-live-dot';
     liveDot.setAttribute('aria-hidden','true');
     liveDot.hidden=true;
     const pageSpan=document.createElement('strong');
     metaLeft.append(liveDot,pageSpan);
     const pctSpan=document.createElement('span');
     pctSpan.hidden=true;
     meta.append(metaLeft,pctSpan);
     const bar=document.createElement('div');
     bar.className='ov-slide-bar';
     bar.hidden=true;
     const fill=document.createElement('i');
     bar.append(fill);
     hud.append(meta,bar);
     wrap.append(hud);
     refs.stage.replaceChildren(wrap);
     dom={wrap,hud,mediaMode:'',img:null,ph:null,phTitle:null,phSub:null,phBtn:null,liveDot,pageSpan,pctSpan,bar,fill};
    }
    if(thumb){
     if(dom.mediaMode!=='thumb'){
      if(dom.ph){dom.ph.remove();dom.ph=null;dom.phTitle=null;dom.phSub=null;dom.phBtn=null}
      const img=new Image();
      img.className='ov-slide-thumb';
      img.alt='Slide hiện tại';
      img.decoding='async';
      dom.wrap.insertBefore(img,dom.hud);
      dom.img=img;
      dom.mediaMode='thumb';
     }
     if(dom.img.src!==thumb)dom.img.src=thumb;
    }else{
     if(dom.mediaMode!=='ph'){
      if(dom.img){dom.img.remove();dom.img=null}
      const ph=document.createElement('div');
      ph.className='ov-slide-placeholder';
      const icon=document.createElement('span');
      icon.className='ov-slide-ph-icon';
      icon.setAttribute('aria-hidden','true');
      icon.textContent='📑';
      const phTitle=document.createElement('strong');
      const phSub=document.createElement('small');
      const phBtn=document.createElement('button');
      phBtn.type='button';
      phBtn.className='ov-slide-ask-mon';
      phBtn.addEventListener('click',e=>{
       e.stopPropagation();
       opts?.onMonitor?.([b],!b.monitorWanted);
       sync();
      });
      ph.append(icon,phTitle,phSub,phBtn);
      dom.wrap.insertBefore(ph,dom.hud);
      dom.ph=ph;
      dom.phTitle=phTitle;
      dom.phSub=phSub;
      dom.phBtn=phBtn;
      dom.mediaMode='ph';
     }
     dom.phTitle.textContent=slideTitle;
     if(b.monitorWanted&&b.monitorFrame?.unsupported){
      dom.phSub.textContent='⚠ Trình duyệt máy này không hỗ trợ chia sẻ màn hình';
      dom.phBtn.textContent='⏹ Tắt yêu cầu';
      dom.phBtn.hidden=false;
     }else if(b.monitorWanted){
      dom.phSub.textContent='📡 Đang chờ học viên bấm "Cho phép" trên máy…';
      dom.phBtn.textContent='⏹ Hủy yêu cầu';
      dom.phBtn.hidden=false;
     }else{
      dom.phSub.textContent=b.online?(isFollow?'Đang theo màn hình giáo viên…':'Đang xem slide (iframe ngoài)'):'Chờ học viên mở slide';
      dom.phBtn.textContent='📡 Yêu cầu chia sẻ màn hình (1.5 FPS)';
      dom.phBtn.hidden=!b.online;
     }
    }
    dom.liveDot.hidden=!isLive;
    const prefix=isFollow?'👁 Theo thầy · ':'';
    dom.pageSpan.textContent=total>0
     ?(prefix+'Trang '+shownPage+' / '+total)
     :(shownPage>0?(prefix+'Trang '+shownPage):(isFollow?'👁 Theo thầy':'Đang mở slide'));
    dom.pctSpan.hidden=!(total>0);
    if(total>0)dom.pctSpan.textContent=percent+'%';
    dom.bar.hidden=!(total>0);
    if(total>0)dom.fill.style.width=percent+'%';
    const badgeIcon=isFollow?'👁 ':'📑 ';
    refs.blocksBadge.textContent=total>0
     ?(badgeIcon+'Trang '+shownPage+'/'+total+' ('+percent+'%)')
     :(shownPage>0?(badgeIcon+(isFollow?'Theo thầy · Tr.':'Trang ')+shownPage):(isFollow?'👁 Theo thầy':'📑 Chế độ Slide'));
    cache.set(b,{slideKey,slideDom:dom});
   }
  }else{
   let draft=null;
   let hasCanvas=false;
   try{
    hasCanvas=!!studio?.canvas?.();
    if(typeof studio?.draft==='function')draft=studio.draft();
   }catch{}

   const modern=!!iframe?.contentDocument?.documentElement?.classList.contains('go-modern')&&!!iframe.contentDocument.getElementById('go-block-style')?.sheet;
   const needRender=!prev||prev.modern!==modern||prev.monKey||prev.slideKey||prev.iframe!==iframe||prev.draft!==draft||(!prev.rendered&&hasCanvas);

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
    cache.set(b,{draft,iframe,modern,rendered:hasCanvas,blockCount});
   }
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

  for(const sb of Array.from(selectedBays))if(!bays.includes(sb))selectedBays.delete(sb);
  rootEl.classList.toggle('ov-selecting',multiMode);
  if(selectModeBtn){
   selectModeBtn.setAttribute('aria-pressed',String(multiMode));
   selectModeBtn.textContent=multiMode?('☑ Đang chọn ('+selectedBays.size+')'):'☑ Chọn nhiều';
  }
  if(lockAllBtn){
   const allLocked=bays.length>0&&bays.every(x=>x.locked);
   lockAllBtn.setAttribute('aria-pressed',String(allLocked));
   lockAllBtn.textContent=allLocked?'🔓 Mở khóa lớp':'🔒 Khóa cả lớp';
   lockAllBtn.title=allLocked?'Cho phép tất cả học viên chỉnh sửa lại':'Khóa màn hình tất cả nhóm (chỉ xem, không tương tác)';
  }
  if(qrWallBtn){
   const missing=bays.filter(x=>!x.paired&&!x.removing).length;
   qrWallBtn.textContent=missing?('📱 QR hàng loạt ('+missing+')'):'📱 QR (đủ lớp)';
   qrWallBtn.title=missing?('Mở toàn bộ '+missing+' mã QR của các nhóm chưa kết nối'):'Tất cả các nhóm đã có học viên kết nối';
   qrWallBtn.classList.toggle('is-done',missing===0&&bays.length>0);
  }
  if(monitorAllBtn){
   const monTargets=bays.filter(x=>!!x.monitorWanted);
   const monLive=monTargets.filter(x=>!!x.monitorFrame?.thumb).length;
   const anyMon=monTargets.length>0;
   monitorAllBtn.setAttribute('aria-pressed',String(anyMon));
   monitorAllBtn.classList.toggle('is-live',anyMon);
   monitorAllBtn.textContent=anyMon?('🟢 Đang xem HV ('+monLive+'/'+monTargets.length+')'):'📡 Xem màn hình HV';
   monitorAllBtn.title=anyMon?'Đang theo dõi màn hình học viên 1.5 FPS · Bấm để bật cho cả lớp hoặc tắt tất cả':'Yêu cầu các máy học viên chia sẻ màn hình 1.5 FPS';
  }
  window.brainQrWall?.sync?.();
  updateBulkBar(bays);

  if(simControls){
   const anySlide=bays.some(x=>!!x.slide?.url);
   const allSlide=bays.length>0&&bays.every(x=>!!x.slide?.url);
   const anyVirtual=bays.some(x=>!x.slide?.url&&x.simMode==='virtual');
   const allVirtual=bays.length>0&&bays.every(x=>!x.slide?.url&&x.simMode==='virtual');
   const allReal=bays.length>0&&bays.every(x=>!x.slide?.url&&x.simMode!=='virtual');
   const isMixed=bays.length>1&&!allReal&&!allVirtual&&!allSlide;
   simControls.realBtn.setAttribute('aria-pressed',String(allReal));
   simControls.virtualBtn.setAttribute('aria-pressed',String(allVirtual));
   simControls.slideBtn.setAttribute('aria-pressed',String(allSlide));
   if(simControls.mixedBadge){
    simControls.mixedBadge.hidden=!isMixed;
   }
   simControls.mapBtn.hidden=!anyVirtual;
   const firstVirtual=bays.find(x=>!x.slide?.url&&x.simMode==='virtual');
   const curId=firstVirtual?.simMap||'straight';
   simControls.currentMapId=curId;
   simControls.mapBtn.textContent='🗺 '+(window.brainVirtualMap?.mapName?.(curId)||curId)+' ▾';
   simControls.slidePickBtn.hidden=!anySlide;
   const slideBays=bays.filter(x=>!!x.slide?.url);
   const firstSlide=slideBays[0]?.slide;
   const sTitle=(firstSlide?.title||window.brainSlide?.deriveTitle?.(firstSlide?.url)||'Slide').slice(0,22);
   simControls.slidePickBtn.textContent='📑 '+sTitle+' ▾';
   simControls.slidePickBtn.title=firstSlide?.title||firstSlide?.url||'Đổi slide';
   const allFollow=slideBays.length>0&&slideBays.every(x=>!!x.slide.follow);
   simControls.slideFollowBtn.hidden=!anySlide;
   simControls.slideFollowBtn.setAttribute('aria-pressed',String(allFollow));
   simControls.slideFollowBtn.textContent=allFollow?'👁 Theo thầy: BẬT':'👁 Tự do';
   simControls.slideFollowBtn.title=allFollow?'Đang khóa học viên theo màn hình giáo viên · Bấm để cho học viên tự lướt':'Học viên đang tự lướt slide · Bấm để khóa theo màn hình giáo viên';
   simControls.slidePresentBtn.hidden=!anySlide;
   const cast=opts?.getScreenCastState?.();
   if(simControls.screenCastBtn){
    const live=!!cast?.active;
    simControls.screenCastBtn.setAttribute('aria-pressed',String(live));
    simControls.screenCastBtn.classList.toggle('is-live',live);
    simControls.screenCastBtn.textContent=live
     ?('🔴 Đang chiếu ('+(cast.watchingCount||0)+'/'+(cast.totalTargets||0)+') · Dừng')
     :'📺 Chiếu màn hình';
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

 function closeContextMenu(){
  if(!ctxMenu)return;
  ctxMenu.remove();
  ctxMenu=null;
 }

 function openContextMenu(b,x,y,startRename){
  closeContextMenu();
  const bays=getBays();
  const canRemove=bays.length>1;
  const label=b.label||('Nhóm '+b.n);
  const isVirtual=b.simMode==='virtual';
  const hasHistory=!!(b.historyButton&&!b.historyButton.hidden);
  const grantBtn=b.row?.querySelector('.grant');
  const canGrant=!!(b.paired&&!isVirtual&&grantBtn&&!grantBtn.hidden);
  const granted=grantBtn?.getAttribute('aria-pressed')==='true';

  const menu=document.createElement('div');
  menu.className='ov-ctx';
  menu.setAttribute('role','menu');
  menu.setAttribute('aria-label','Thao tác '+label);

  const head=document.createElement('div');
  head.className='ov-ctx-head';
  head.textContent=label+(isVirtual?' · Mô hình ảo':b.connected?' · Brain đã nối':'');
  menu.append(head);

  const addItem=(icon,text,onClick,{danger=false,disabled=false}={})=>{
   const btn=document.createElement('button');
   btn.type='button';
   btn.className='ov-ctx-item'+(danger?' danger':'');
   btn.setAttribute('role','menuitem');
   btn.disabled=!!disabled;
   btn.innerHTML='<span aria-hidden="true"></span><span></span>';
   btn.children[0].textContent=icon;
   btn.children[1].textContent=text;
   btn.onclick=e=>{
    e.stopPropagation();
    closeContextMenu();
    onClick();
   };
   menu.append(btn);
  };
  const addSep=()=>{
   const hr=document.createElement('div');
   hr.className='ov-ctx-sep';
   hr.setAttribute('role','separator');
   menu.append(hr);
  };

  addItem('📂','Mở chỉnh sửa chi tiết',()=>{opts?.onSelect?.(b);close()});
  addItem('✎','Đổi tên nhóm',()=>{startRename?.({stopPropagation(){}})});
  addItem(b.locked?'🔓':'🔒',b.locked?'Mở khóa màn hình học viên':'Khóa màn hình (chỉ xem)',()=>{opts?.onLock?.([b],!b.locked);sync()});
  addItem('⛶',b.studentFullscreen?'Thoát toàn màn hình học viên':'Yêu cầu học viên toàn màn hình',()=>{opts?.onFullscreen?.([b],!b.studentFullscreen);sync()});
  addItem('📡',b.monitorWanted?'Tắt xem màn hình máy này':'Xem màn hình máy này (1–2 FPS)',()=>{opts?.onMonitor?.([b],!b.monitorWanted);sync()});
  if(b.monitorWanted&&b.monitorFrame?.thumb){
   addItem('🔍','Phóng to màn hình học viên',()=>{opts?.onPreviewMonitor?.(b)});
  }
  addItem('📑',b.slide?.url?'Đổi link Slide (PDF/PPT)…':'Chuyển sang chế độ xem Slide…',()=>{
   window.brainSlide?.openTeacherModal?.({
    targetLabel:b.label||('Nhóm '+b.n),
    currentSlide:b.slide||null,
    onSend:slide=>{opts?.onSlide?.([b],slide);sync()},
    onClear:b.slide?.url?()=>{opts?.onSlide?.([b],null);sync()}:null
   });
  });
  if(b.slide?.url){
   addItem('👁',b.slide.follow?'Cho học viên tự lướt slide':'Khóa theo màn hình giáo viên',()=>{opts?.onSlideFollow?.([b],!b.slide.follow);sync()});
   addItem('🤖','Thoát Slide → Về lập trình thực tế',()=>{opts?.onModeOne?.(b,'real',b.simMap);sync()});
   addItem('🗺','Thoát Slide → Lập trình ảo…',()=>{
    window.brainVirtualMap?.openMapPicker?.({
     currentId:b.simMap||'straight',
     title:'Chọn sa bàn mô hình ảo · '+label,
     onPick:(id,customBoard)=>{opts?.onModeOne?.(b,'virtual',id,customBoard);sync()}
    });
   });
  }
  const castNow=opts?.getScreenCastState?.();
  if(castNow?.active&&castNow.isTargeted?.(b)){
   addItem('⏹','Dừng chiếu màn hình giáo viên',()=>{opts?.onScreenCast?.();sync()});
  }else if(b.auth){
   addItem('📺','Chiếu màn hình thầy cho nhóm này',()=>{opts?.onScreenCast?.([b]);sync()});
  }
  addItem('📋','Phát bài nhóm này cho cả lớp',()=>{opts?.onBroadcast?.(b,bays.filter(x=>x!==b));sync()},{disabled:bays.length<=1});
  addSep();

  if(b.paired){
   addItem('🔌','Ngắt học viên (đóng QR)',()=>{opts?.onAction?.(b,'qr');sync()});
  }else if(b.auth){
   addItem('📱','Xem mã QR nhóm',()=>{opts?.onAction?.(b,'show-qr');close()});
   addItem('⊘','Thu hồi mã QR',()=>{opts?.onAction?.(b,'qr');sync()});
  }else{
   addItem('📱','Tạo mã QR cho nhóm',()=>{opts?.onAction?.(b,'qr')});
  }

  if(!isVirtual){
   addItem('🗺','Lập trình ảo · Chọn sa bàn…',()=>{
    window.brainVirtualMap?.openMapPicker?.({
     currentId:b.simMap||'straight',
     title:'Chọn sa bàn mô hình ảo · '+label,
     onPick:(id,customBoard)=>{opts?.onModeOne?.(b,'virtual',id,customBoard);sync()}
    });
   });
   addItem('🔵',b.connected?'Ngắt Bluetooth Brain':'Kết nối Bluetooth Brain',()=>{opts?.onAction?.(b,'connect');sync()});
  }else{
   addItem('🗺','Đổi sa bàn ảo…',()=>{
    window.brainVirtualMap?.openMapPicker?.({
     currentId:b.simMap||'straight',
     title:'Đổi sa bàn mô hình ảo · '+label,
     onPick:(id,customBoard)=>{opts?.onModeOne?.(b,'virtual',id,customBoard);sync()}
    });
   });
   addItem('🤖','Chuyển về mô hình thực tế',()=>{opts?.onModeOne?.(b,'real',b.simMap);sync()});
  }
  addItem('▶',isVirtual?'Chạy mô hình ảo':'Chạy chương trình',()=>{opts?.onAction?.(b,'run');sync()},{disabled:!!b.slide?.url||!!(castNow?.active&&castNow.isTargeted?.(b))});
  addItem('■','Dừng robot',()=>{opts?.onStop?.(b);sync()});
  if(canGrant){
   addItem('🎮',granted?'Mở khóa chạy':'Khóa chạy',()=>{opts?.onAction?.(b,'grant');sync()},{disabled:grantBtn.disabled});
  }

  addSep();
  if(hasHistory){
   addItem('◷','Xem lịch sử phiên',()=>{opts?.onAction?.(b,'history')});
  }
  addItem('💾','Tải bài (.goblocks)',()=>{opts?.onAction?.(b,'download')});

  if(canRemove){
   addSep();
   addItem('✕','Xóa nhóm này',()=>{opts?.onRemove?.(b)},{danger:true});
  }

  document.body.append(menu);
  ctxMenu=menu;

  const rect=menu.getBoundingClientRect();
  const left=Math.max(8,Math.min(x,window.innerWidth-rect.width-8));
  const top=Math.max(8,Math.min(y,window.innerHeight-rect.height-8));
  menu.style.left=left+'px';
  menu.style.top=top+'px';
  menu.querySelector('button:not(:disabled)')?.focus();
 }

 function updateBulkBar(bays){
  if(!bulkBarEl)return;
  const sel=bays.filter(b=>selectedBays.has(b));
  bulkBarEl.hidden=!multiMode&&!sel.length;
  if(bulkBarEl.hidden)return;
  const label=bulkBarEl.querySelector('.ov-bulk-count');
  if(label)label.textContent=sel.length?('Đã chọn '+sel.length+'/'+bays.length+' nhóm'):'Bấm vào các thẻ để chọn nhiều nhóm';
  for(const btn of bulkBarEl.querySelectorAll('[data-need-sel]'))btn.disabled=!sel.length;
  const delBtn=bulkBarEl.querySelector('[data-bulk="delete"]');
  if(delBtn)delBtn.disabled=!sel.length||sel.length>=bays.length;
 }

 function createBulkBar(){
  const bar=document.createElement('div');
  bar.className='ov-bulk';
  bar.hidden=true;
  bar.setAttribute('role','region');
  bar.setAttribute('aria-label','Thao tác hàng loạt');

  const count=document.createElement('strong');
  count.className='ov-bulk-count';

  const selAll=document.createElement('button');
  selAll.type='button';selAll.className='ov-bulk-btn';selAll.textContent='Chọn tất cả';
  selAll.onclick=()=>{for(const b of getBays())selectedBays.add(b);sync()};

  const clearSel=document.createElement('button');
  clearSel.type='button';clearSel.className='ov-bulk-btn';clearSel.textContent='Bỏ chọn';
  clearSel.onclick=()=>{selectedBays.clear();multiMode=false;sync()};

  const getSelected=()=>getBays().filter(b=>selectedBays.has(b));

  const lockBtn=document.createElement('button');
  lockBtn.type='button';lockBtn.className='ov-bulk-btn ov-bulk-warn';lockBtn.dataset.needSel='1';
  lockBtn.textContent='🔒 Khóa màn hình';
  lockBtn.onclick=()=>{opts?.onLock?.(getSelected(),true);sync()};

  const unlockBtn=document.createElement('button');
  unlockBtn.type='button';unlockBtn.className='ov-bulk-btn';unlockBtn.dataset.needSel='1';
  unlockBtn.textContent='🔓 Mở khóa';
  unlockBtn.onclick=()=>{opts?.onLock?.(getSelected(),false);sync()};

  const virtBtn=document.createElement('button');
  virtBtn.type='button';virtBtn.className='ov-bulk-btn ov-bulk-primary';virtBtn.dataset.needSel='1';
  virtBtn.textContent='🗺 Lập trình ảo…';
  virtBtn.onclick=()=>{
   const targets=getSelected();
   if(!targets.length)return;
   window.brainVirtualMap?.openMapPicker?.({
    currentId:targets[0]?.simMap||'straight',
    title:'Chọn sa bàn ảo cho '+targets.length+' nhóm đã chọn',
    onPick:(id,customBoard)=>{
     for(const b of targets)opts?.onModeOne?.(b,'virtual',id,customBoard);
     sync();
    }
   });
  };

  const realBtn=document.createElement('button');
  realBtn.type='button';realBtn.className='ov-bulk-btn';realBtn.dataset.needSel='1';
  realBtn.textContent='🤖 Về thực tế';
  realBtn.onclick=()=>{
   for(const b of getSelected())opts?.onModeOne?.(b,'real',b.simMap);
   sync();
  };

  const runBtn=document.createElement('button');
  runBtn.type='button';runBtn.className='ov-bulk-btn ov-bulk-run';runBtn.dataset.needSel='1';
  runBtn.textContent='▶ Chạy';
  runBtn.onclick=()=>{for(const b of getSelected())opts?.onAction?.(b,'run');sync()};

  const stopBtn=document.createElement('button');
  stopBtn.type='button';stopBtn.className='ov-bulk-btn';stopBtn.dataset.needSel='1';
  stopBtn.textContent='■ Dừng';
  stopBtn.onclick=()=>{for(const b of getSelected())opts?.onStop?.(b);sync()};

  const fsBtn=document.createElement('button');
  fsBtn.type='button';fsBtn.className='ov-bulk-btn';fsBtn.dataset.needSel='1';
  fsBtn.textContent='⛶ Toàn màn hình HV';
  fsBtn.onclick=()=>{
   const targets=getSelected();
   const allFs=targets.length>0&&targets.every(x=>x.studentFullscreen);
   opts?.onFullscreen?.(targets,!allFs);
   sync();
  };

  const slideBulkBtn=document.createElement('button');
  slideBulkBtn.type='button';slideBulkBtn.className='ov-bulk-btn';slideBulkBtn.dataset.needSel='1';
  slideBulkBtn.textContent='📑 Chế độ Slide';
  slideBulkBtn.onclick=()=>{
   const targets=getSelected();
   if(!targets.length)return;
   const anySlide=targets.find(x=>x.slide?.url)?.slide||null;
   window.brainSlide?.openTeacherModal?.({
    targetLabel:targets.length+' nhóm đã chọn',
    currentSlide:anySlide,
    onSend:slide=>{opts?.onSlide?.(targets,slide);sync()},
    onClear:anySlide?()=>{opts?.onSlide?.(targets,null);sync()}:null
   });
  };

  const screenBulkBtn=document.createElement('button');
  screenBulkBtn.type='button';screenBulkBtn.className='ov-bulk-btn';screenBulkBtn.dataset.needSel='1';
  screenBulkBtn.textContent='📺 Chiếu màn hình';
  screenBulkBtn.onclick=()=>{
   const targets=getSelected();
   if(!targets.length)return;
   opts?.onScreenCast?.(targets);
  };

  const monBulkBtn=document.createElement('button');
  monBulkBtn.type='button';monBulkBtn.className='ov-bulk-btn';monBulkBtn.dataset.needSel='1';
  monBulkBtn.textContent='📡 Xem màn hình HV';
  monBulkBtn.onclick=()=>{
   const targets=getSelected();
   if(!targets.length)return;
   const allMon=targets.every(x=>!!x.monitorWanted);
   opts?.onMonitor?.(targets,!allMon);
   sync();
  };

  const qrBulkBtn=document.createElement('button');
  qrBulkBtn.type='button';qrBulkBtn.className='ov-bulk-btn ov-bulk-primary';qrBulkBtn.dataset.needSel='1';
  qrBulkBtn.textContent='📱 Mở QR';
  qrBulkBtn.title='Mở mã QR hàng loạt cho các nhóm chưa kết nối trong vùng chọn';
  qrBulkBtn.onclick=()=>{
   const targets=getSelected();
   if(!targets.length)return;
   opts?.onBulkQr?.(targets);
  };

  const delBtn=document.createElement('button');
  delBtn.type='button';delBtn.className='ov-bulk-btn ov-bulk-danger';delBtn.dataset.needSel='1';delBtn.dataset.bulk='delete';
  delBtn.textContent='✕ Xóa';
  delBtn.onclick=()=>{
   const targets=getSelected();
   if(!targets.length)return;
   opts?.onRemoveMany?.(targets);
   selectedBays.clear();
   sync();
  };

  bar.append(count,selAll,clearSel,qrBulkBtn,lockBtn,unlockBtn,fsBtn,slideBulkBtn,screenBulkBtn,monBulkBtn,virtBtn,realBtn,runBtn,stopBtn,delBtn);
  return bar;
 }

 function close(){
  if(!rootEl||!opened)return;
  closeContextMenu();
  selectedBays.clear();
  multiMode=false;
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
  if(document.querySelector('dialog[open]')||window.brainQrWall?.isOpen?.())return;

  if(key==='Escape'){
   e.preventDefault();
   e.stopImmediatePropagation();
   if(ctxMenu){closeContextMenu();return}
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

  const simWrap=document.createElement('div');
  simWrap.className='ov-sim';
  simWrap.setAttribute('role','group');
  simWrap.setAttribute('aria-label','Chế độ lớp học (Thực tế / Mô hình ảo / Xem Slide)');
  const realBtn=document.createElement('button');
  realBtn.type='button';
  realBtn.textContent='🤖 Thực tế';
  realBtn.setAttribute('aria-pressed','true');
  const virtualBtn=document.createElement('button');
  virtualBtn.type='button';
  virtualBtn.textContent='🗺 Mô hình ảo';
  virtualBtn.setAttribute('aria-pressed','false');
  const slideBtn=document.createElement('button');
  slideBtn.type='button';
  slideBtn.textContent='📑 Xem Slide';
  slideBtn.setAttribute('aria-pressed','false');
  const screenCastBtn=document.createElement('button');
  screenCastBtn.type='button';
  screenCastBtn.className='ov-screen-cast-btn';
  screenCastBtn.textContent='📺 Chiếu màn hình';
  screenCastBtn.title='Chiếu trực tiếp màn hình/tab Slide của thầy (kể cả Google Drive chặn tải) xuống toàn bộ máy học viên qua LAN';
  screenCastBtn.setAttribute('aria-pressed','false');
  screenCastBtn.onclick=()=>opts?.onScreenCast?.();
  const mapBtn=document.createElement('button');
  mapBtn.type='button';
  mapBtn.className='ov-map-select';
  mapBtn.setAttribute('aria-label','Chọn sa bàn mô hình ảo cho tất cả nhóm');
  mapBtn.hidden=true;
  mapBtn.textContent='🗺 Chọn sa bàn ▾';
  const slidePickBtn=document.createElement('button');
  slidePickBtn.type='button';
  slidePickBtn.className='ov-map-select ov-slide-select';
  slidePickBtn.setAttribute('aria-label','Đổi link slide đang chiếu');
  slidePickBtn.hidden=true;
  slidePickBtn.textContent='📑 Đổi slide ▾';
  const slideFollowBtn=document.createElement('button');
  slideFollowBtn.type='button';
  slideFollowBtn.className='ov-slide-follow';
  slideFollowBtn.setAttribute('aria-pressed','false');
  slideFollowBtn.hidden=true;
  slideFollowBtn.textContent='👁 Tự do';
  const slidePresentBtn=document.createElement('button');
  slidePresentBtn.type='button';
  slidePresentBtn.className='ov-slide-present';
  slidePresentBtn.hidden=true;
  slidePresentBtn.textContent='🖥 Trình chiếu';
  slidePresentBtn.title='Mở toàn màn hình Slide giáo viên để trình chiếu và lật trang cho học viên';
  const openAllMapModal=()=>{
   const curId=simControls?.currentMapId||'straight';
   window.brainVirtualMap?.openMapPicker?.({
    currentId:curId,
    title:'Chọn sa bàn mô hình ảo cho tất cả nhóm',
    onPick:(id,customBoard)=>{opts?.onModeAll?.('virtual',id,customBoard);sync()}
   });
  };
  const openAllSlideModal=()=>{
   const all=getBays();
   const curSlide=all.find(x=>x.slide?.url)?.slide||null;
   window.brainSlide?.openTeacherModal?.({
    targetLabel:'Tất cả '+all.length+' nhóm',
    currentSlide:curSlide,
    onSend:slide=>{opts?.onSlide?.(all,slide);sync()},
    onClear:curSlide?()=>{opts?.onSlide?.(all,null);sync()}:null
   });
  };
  const mixedBadge=document.createElement('span');
  mixedBadge.className='ov-sim-mixed';
  mixedBadge.textContent='⚡ Chế độ riêng từng nhóm';
  mixedBadge.title='Các nhóm đang ở chế độ khác nhau · Bấm Thực tế / Mô hình ảo / Xem Slide để đồng bộ toàn lớp';
  mixedBadge.hidden=true;
  realBtn.onclick=()=>{opts?.onModeAll?.('real',simControls?.currentMapId||'straight');sync()};
  virtualBtn.onclick=openAllMapModal;
  slideBtn.onclick=openAllSlideModal;
  mapBtn.onclick=openAllMapModal;
  slidePickBtn.onclick=openAllSlideModal;
  slideFollowBtn.onclick=()=>{
   const slideBays=getBays().filter(x=>!!x.slide?.url);
   if(!slideBays.length)return;
   const allFollow=slideBays.every(x=>!!x.slide.follow);
   opts?.onSlideFollow?.(slideBays,!allFollow);
   sync();
  };
  slidePresentBtn.onclick=()=>{
   const list=getBays();
   const target=list.find(x=>x.row?.classList.contains('active')&&x.slide?.url)||list.find(x=>x.slide?.url);
   if(target)opts?.onSelect?.(target);
   close();
  };
  window.addEventListener('brain-virtual-maps-ready',()=>sync());
  simWrap.append(realBtn,virtualBtn,slideBtn,screenCastBtn,mixedBadge,mapBtn,slidePickBtn,slideFollowBtn,slidePresentBtn);
  simControls={realBtn,virtualBtn,slideBtn,screenCastBtn,mixedBadge,mapBtn,slidePickBtn,slideFollowBtn,slidePresentBtn,currentMapId:'straight'};

  selectModeBtn=document.createElement('button');
  selectModeBtn.type='button';
  selectModeBtn.className='ov-btn';
  selectModeBtn.textContent='☑ Chọn nhiều';
  selectModeBtn.setAttribute('aria-pressed','false');
  selectModeBtn.onclick=()=>{
   multiMode=!multiMode;
   if(!multiMode)selectedBays.clear();
   sync();
  };

  lockAllBtn=document.createElement('button');
  lockAllBtn.type='button';
  lockAllBtn.className='ov-btn ov-btn-lock';
  lockAllBtn.textContent='🔒 Khóa cả lớp';
  lockAllBtn.setAttribute('aria-pressed','false');
  lockAllBtn.onclick=()=>{
   const bays=getBays();
   const allLocked=bays.length>0&&bays.every(x=>x.locked);
   opts?.onLock?.(bays,!allLocked);
   sync();
  };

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

  const runAllBtn=document.createElement('button');
  runAllBtn.type='button';
  runAllBtn.className='ov-btn ov-btn-run';
  runAllBtn.textContent='▶ Chạy tất cả';
  runAllBtn.title='Chạy chương trình tất cả các nhóm';
  runAllBtn.onclick=()=>{
   const cast=opts?.getScreenCastState?.();
   for(const b of getBays()){
    if(b.slide?.url||(cast?.active&&cast.isTargeted?.(b)))continue;
    opts?.onAction?.(b,'run');
   }
   sync();
  };

  const stopAllBtn=document.createElement('button');
  stopAllBtn.type='button';
  stopAllBtn.className='ov-btn ov-btn-stop';
  stopAllBtn.textContent='■ Dừng tất cả';
  stopAllBtn.title='Dừng robot tất cả các nhóm';
  stopAllBtn.onclick=()=>{for(const b of getBays())opts?.onStop?.(b);sync()};

  qrWallBtn=document.createElement('button');
  qrWallBtn.type='button';
  qrWallBtn.className='ov-btn ov-btn-qr';
  qrWallBtn.textContent='📱 QR hàng loạt';
  qrWallBtn.title='Mở mã QR hàng loạt cho các nhóm chưa có học viên kết nối';
  qrWallBtn.onclick=()=>opts?.onBulkQr?.();

  monitorAllBtn=document.createElement('button');
  monitorAllBtn.type='button';
  monitorAllBtn.className='ov-btn ov-btn-monitor';
  monitorAllBtn.textContent='📡 Xem màn hình HV';
  monitorAllBtn.title='Yêu cầu các máy học viên chia sẻ màn hình 1.5 FPS';
  monitorAllBtn.setAttribute('aria-pressed','false');
  monitorAllBtn.onclick=()=>{
   const list=getBays();
   const allMon=list.length>0&&list.every(x=>!!x.monitorWanted);
   opts?.onMonitor?.(list,!allMon);
   sync();
  };

  const stylePicker=document.createElement('div');
  stylePicker.className='ov-sim ov-block-style';
  stylePicker.setAttribute('role','group');
  stylePicker.setAttribute('aria-label','Giao diện câu lệnh cả lớp');
  const feedback=document.createElement('span');
  feedback.setAttribute('role','status');
  const styles=[true,false];
  const options=styles.map(value=>{
   const btn=document.createElement('button');
   btn.type='button';btn.textContent=value?'Câu lệnh mới · GO 4.68':'Câu lệnh cũ';
   btn.title=value?'Mặc định cho cả lớp · Nhóm lệnh theo thiết bị và chức năng':'Cả lớp · Nhóm lệnh theo danh mục cũ';
   btn.setAttribute('aria-pressed',String(value===opts.getBlockStyle()));
   btn.onclick=async()=>{
    options.forEach((o,i)=>{o.disabled=true;o.setAttribute('aria-pressed',String(styles[i]===value))});
    feedback.textContent='Đang đồng bộ…';
    try{
     const failed=await opts.setBlockStyle(value);sync();
     feedback.textContent=failed?failed+' nhóm chưa nhận · Bấm lại để thử':'';
    }finally{options.forEach(o=>o.disabled=false)}
   };
   return btn;
  });
  stylePicker.append(...options,feedback);
  controls.append(simWrap,stylePicker,qrWallBtn,monitorAllBtn,runAllBtn,stopAllBtn,selectModeBtn,lockAllBtn,density,addBtn,closeBtn);
  bar.append(heading,filterBarEl,controls);

  const body=document.createElement('div');
  body.className='ov-body';
  gridEl=document.createElement('div');
  gridEl.className='ov-grid';
  body.append(gridEl);

  bulkBarEl=createBulkBar();
  rootEl.append(bar,body,bulkBarEl);
  container.append(rootEl);

  if(!keyBound){
   document.addEventListener('keydown',onKeyDown,true);
   document.addEventListener('pointerdown',e=>{if(ctxMenu&&!ctxMenu.contains(e.target))closeContextMenu()},true);
   window.addEventListener('resize',closeContextMenu);
   keyBound=true;
  }

  updateToggleBtn();
 }

 window.brainOverview={init,open,close,toggle,isOpen,sync};
})();
