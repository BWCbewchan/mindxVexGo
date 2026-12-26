/* Brain Hub Floating Mini-Map — reuses existing RoboCode 3D stage & /challenges maps */
(function(){
 'use strict';

 const DEFAULT_MAPS=[
  {id:'straight',name:'01 · Đường thẳng'},
  {id:'corner',name:'02 · Góc vuông'},
  {id:'zigzag',name:'03 · Đường zíc zắc'},
  {id:'mx-vr-wall',name:'Mê cung tường'},
  {id:'mx-disc-maze',name:'Mê cung đĩa'}
 ];

 const CUSTOM_FIELDS_KEY='mx.custom.fields.v1';
 function readCustomFields(){
  try{
   const raw=JSON.parse(localStorage.getItem(CUSTOM_FIELDS_KEY)||'{}');
   return raw&&typeof raw==='object'?raw:{};
  }catch{return {}}
 }
 function getCustomBoard(id){
  if(!id||!id.startsWith('custom-'))return undefined;
  return readCustomFields()[id];
 }
 function saveCustomBoard(id,board){
  if(!id||!id.startsWith('custom-')||!board||typeof board!=='object')return;
  try{
   const all=readCustomFields();
   all[id]=board;
   localStorage.setItem(CUSTOM_FIELDS_KEY,JSON.stringify(all));
  }catch{}
 }
 function getCustomMaps(){
  return Object.entries(readCustomFields()).map(([id,b])=>({
   id,
   name:(b&&typeof b.name==='string'&&b.name.trim())?b.name.trim():'Sa bàn tự tạo',
   description:'Sa bàn 3D tự thiết kế',
   difficulty:'custom',
   customBoard:b
  })).reverse();
 }
 function deleteCustomBoard(id){
  if(!id||!id.startsWith('custom-'))return;
  try{
   const all=readCustomFields();
   delete all[id];
   localStorage.setItem(CUSTOM_FIELDS_KEY,JSON.stringify(all));
  }catch{}
 }
 function captureBuilderPreview(iframe){
  try{
   const src=iframe.contentDocument?.querySelector('canvas');
   if(!src||!src.width||!src.height)return '';
   const out=document.createElement('canvas');
   out.width=360;out.height=225;
   const ctx=out.getContext('2d');
   if(!ctx)return '';
   const sr=src.width/src.height,dr=out.width/out.height;
   let sx=0,sy=0,sw=src.width,sh=src.height;
   if(sr>dr){sw=src.height*dr;sx=(src.width-sw)/2}
   else{sh=src.width/dr;sy=(src.height-sh)/2}
   ctx.drawImage(src,sx,sy,sw,sh,0,0,out.width,out.height);
   const data=out.toDataURL('image/webp',0.78);
   return data.length>200?data:'';
  }catch{return ''}
 }
 function renderCustomThumb(board){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 170 170');
  svg.className.baseVal='vmap-custom-svg';
  const ns='http://www.w3.org/2000/svg';
  const mk=(tag,attrs)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el};
  svg.append(mk('rect',{x:0,y:0,width:170,height:170,fill:'#eaf1f8'}));
  svg.append(mk('rect',{x:10,y:10,width:150,height:150,rx:4,fill:'#ffffff',stroke:'#64748b','stroke-width':2}));
  for(let i=1;i<15;i++){
   svg.append(mk('line',{x1:10+i*10,y1:10,x2:10+i*10,y2:160,stroke:'#e2e8f0','stroke-width':0.7}));
   svg.append(mk('line',{x1:10,y1:10+i*10,x2:160,y2:10+i*10,stroke:'#e2e8f0','stroke-width':0.7}));
  }
  const cell=(idx,color,r=0)=>{
   const x=10+(idx%15)*10,y=10+Math.floor(idx/15)*10;
   if(r)svg.append(mk('circle',{cx:x+5,cy:y+5,r,fill:color}));
   else svg.append(mk('rect',{x:x+1,y:y+1,width:8,height:8,rx:1.5,fill:color}));
  };
  const palette={line:'#1f2937',red:'#ef4444',green:'#22c55e',blue:'#3b82f6',wall:'#334155',post:'#475569',crate:'#d97706',disc:'#7c3aed'};
  for(const [k,color] of Object.entries(palette)){
   if(Array.isArray(board?.[k]))for(const idx of board[k])cell(idx,color,k==='post'||k==='disc'?3.5:0);
  }
  if(Array.isArray(board?.cp)){
   board.cp.forEach(idx=>{
    const x=10+(idx%15)*10+5,y=10+Math.floor(idx/15)*10+5;
    svg.append(mk('circle',{cx:x,cy:y,r:4.2,fill:'#fff',stroke:'#f59e0b','stroke-width':2}));
   });
  }
  if(Number.isInteger(board?.goal)){
   const gx=10+(board.goal%15)*10+5,gy=10+Math.floor(board.goal/15)*10+5;
   svg.append(mk('circle',{cx:gx,cy:gy,r:4.8,fill:'#10b981',stroke:'#fff','stroke-width':1.5}));
  }
  const sx=10+(112%15)*10+5,sy=10+Math.floor(112/15)*10+5;
  svg.append(mk('circle',{cx:sx,cy:sy,r:4.5,fill:'#2e92f7',stroke:'#fff','stroke-width':1.5}));
  return svg;
 }

 const instances=new Set();
 const api={
  MAPS:DEFAULT_MAPS.slice(),
  mapName,
  getCustomBoard,
  saveCustomBoard,
  openMapPicker,
  openCustomBuilder,
  create
 };
 window.brainVirtualMap=api;

 fetch('/studio/relay')
  .then(r=>r.ok?r.json():null)
  .then(data=>{
   if(!Array.isArray(data?.maps)||!data.maps.length)return;
   api.MAPS=data.maps.map(m=>({
    id:m.id,
    name:m.name||m.id,
    description:m.description||'',
    difficulty:m.difficulty||''
   }));
   for(const inst of instances)inst._refreshTitle();
   window.dispatchEvent(new Event('brain-virtual-maps-ready'));
  })
  .catch(()=>{});

 function mapName(id){
  if(id&&id.startsWith('custom-')){
   const b=getCustomBoard(id);
   if(b?.name)return b.name;
  }
  return api.MAPS.find(m=>m.id===id)?.name||id||'01 · Đường thẳng';
 }

 const DIFF_LABELS={custom:'Tự tạo',easy:'Dễ',medium:'Trung bình',hard:'Khó',free:'Tự do / VR'};
 let pickerDialog=null;
 let builderDialog=null;

 function openCustomBuilder({onSaved}={}){
  if(builderDialog){builderDialog.close();builderDialog.remove();builderDialog=null}
  const dlg=document.createElement('dialog');
  dlg.className='vmap-builder-dialog';
  dlg.setAttribute('aria-label','Tự tạo sa bàn 3D');

  const head=document.createElement('div');
  head.className='vmap-picker-head';
  const h2=document.createElement('strong');
  h2.textContent='Tự tạo sa bàn 3D';
  const closeBtn=document.createElement('button');
  closeBtn.type='button';
  closeBtn.className='vmap-picker-close';
  closeBtn.textContent='Đóng ×';
  closeBtn.onclick=()=>dlg.close();
  head.append(h2,closeBtn);

  const iframe=document.createElement('iframe');
  iframe.className='vmap-builder-frame';
  iframe.title='Trình tạo sa bàn 3D';
  iframe.src='/challenges/custom?embed=1';

  const beforeIds=new Set(Object.keys(readCustomFields()));
  const onMsg=e=>{
   if(e.origin!==location.origin||e.source!==iframe.contentWindow)return;
   if(e.data?.channel!=='mx-field')return;
   if(e.data.escape){dlg.close();return}
   if(e.data.board){
    const preview=captureBuilderPreview(iframe);
    const all=readCustomFields();
    let savedId=Object.keys(all).find(k=>!beforeIds.has(k));
    const board={...(all[savedId]||e.data.board),...(preview?{preview}:{})};
    if(!savedId)savedId='custom-'+(crypto.randomUUID?.()||Date.now());
    saveCustomBoard(savedId,board);
    dlg.close();
    onSaved?.(savedId,board);
   }
  };
  window.addEventListener('message',onMsg);
  dlg.addEventListener('close',()=>{
   window.removeEventListener('message',onMsg);
   iframe.src='about:blank';
   dlg.remove();
   if(builderDialog===dlg)builderDialog=null;
  });
  dlg.append(head,iframe);
  document.body.append(dlg);
  builderDialog=dlg;
  dlg.showModal();
 }

 function openMapPicker({currentId='straight',title='Chọn sa bàn mô hình ảo',onPick}={}){
  if(pickerDialog){pickerDialog.close();pickerDialog.remove();pickerDialog=null}
  const dlg=document.createElement('dialog');
  dlg.className='vmap-picker-dialog';
  dlg.setAttribute('aria-label',title);

  const head=document.createElement('div');
  head.className='vmap-picker-head';
  const h2=document.createElement('strong');
  h2.textContent=title;
  const search=document.createElement('input');
  search.type='search';
  search.className='vmap-picker-search';
  search.placeholder='Tìm tên sa bàn…';
  search.setAttribute('aria-label','Tìm sa bàn');
  const createBtn=document.createElement('button');
  createBtn.type='button';
  createBtn.className='vmap-picker-create';
  createBtn.textContent='＋ Tự tạo sa bàn';
  createBtn.onclick=()=>{
   dlg.close();
   openCustomBuilder({
    onSaved:(newId,board)=>{
     onPick?.(newId,board);
    }
   });
  };
  const closeBtn=document.createElement('button');
  closeBtn.type='button';
  closeBtn.className='vmap-picker-close';
  closeBtn.textContent='Đóng ×';
  closeBtn.onclick=()=>dlg.close();
  head.append(h2,search,createBtn,closeBtn);

  const filters=document.createElement('div');
  filters.className='vmap-picker-filters';
  let activeDiff=currentId&&currentId.startsWith('custom-')?'custom':'all';
  const customCount=getCustomMaps().length;
  const diffDefs=[
   ['all','Tất cả'],
   ['easy','Dễ'],
   ['medium','Trung bình'],
   ['hard','Khó'],
   ['free','Tự do / VR'],
   ['custom','Sa bàn đã tạo'+(customCount?' ('+customCount+')':'')]
  ];
  for(const [id,label] of diffDefs){
   const btn=document.createElement('button');
   btn.type='button';
   btn.dataset.diff=id;
   if(id==='custom')btn.className='vmap-filter-custom';
   btn.textContent=label;
   btn.setAttribute('aria-pressed',String(id===activeDiff));
   btn.onclick=()=>{
    activeDiff=id;
    for(const b of filters.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.diff===activeDiff));
    renderGrid();
   };
   filters.append(btn);
  }

  const body=document.createElement('div');
  body.className='vmap-picker-body';
  const grid=document.createElement('div');
  grid.className='vmap-picker-grid';
  body.append(grid);

  function updateCustomTabLabel(){
   const btn=filters.querySelector('button[data-diff="custom"]');
   if(!btn)return;
   const c=getCustomMaps().length;
   btn.textContent='Sa bàn đã tạo'+(c?' ('+c+')':'');
  }

  function renderGrid(){
   const q=search.value.trim().toLowerCase();
   const source=activeDiff==='custom'?getCustomMaps():api.MAPS;
   const list=source.filter(m=>{
    if(activeDiff!=='all'&&activeDiff!=='custom'&&(m.difficulty||'free')!==activeDiff)return false;
    if(q&&!(m.name||'').toLowerCase().includes(q)&&!(m.description||'').toLowerCase().includes(q)&&!m.id.toLowerCase().includes(q))return false;
    return true;
   });
   if(!list.length){
    grid.innerHTML=activeDiff==='custom'
     ?'<p class="vmap-picker-empty">Chưa có sa bàn tự tạo nào. Bấm <b>＋ Tự tạo sa bàn</b> ở góc trên để thiết kế sa bàn riêng.</p>'
     :'<p class="vmap-picker-empty">Không tìm thấy sa bàn phù hợp.</p>';
    return;
   }
   const frag=document.createDocumentFragment();
   for(const m of list){
    const card=document.createElement('div');
    card.role='button';
    card.tabIndex=0;
    card.className='vmap-picker-card'+(m.id===currentId?' active':'');
    const pick=()=>{
     dlg.close();
     onPick?.(m.id,m.customBoard);
    };
    card.onclick=e=>{
     if(e.target.closest('.vmap-picker-del'))return;
     pick();
    };
    card.onkeydown=e=>{
     if(e.key==='Enter'||e.key===' '){e.preventDefault();pick()}
    };

    const thumb=document.createElement('div');
    thumb.className='vmap-picker-thumb';
    if(m.difficulty==='custom'&&m.customBoard){
     if(typeof m.customBoard.preview==='string'&&m.customBoard.preview.startsWith('data:image/')){
      const img=document.createElement('img');
      img.src=m.customBoard.preview;
      img.alt=m.name;
      thumb.append(img);
     }else{
      thumb.append(renderCustomThumb(m.customBoard));
     }
     const del=document.createElement('button');
     del.type='button';
     del.className='vmap-picker-del';
     del.textContent='✕';
     del.title='Xóa sa bàn "'+m.name+'"';
     del.setAttribute('aria-label','Xóa sa bàn '+m.name);
     del.onclick=e=>{
      e.stopPropagation();
      if(!confirm('Xóa sa bàn tự tạo "'+m.name+'"?'))return;
      deleteCustomBoard(m.id);
      updateCustomTabLabel();
      renderGrid();
     };
     thumb.append(del);
    }else{
     const img=document.createElement('img');
     img.src='/blocky/previews/'+encodeURIComponent(m.id)+'.webp';
     img.alt=m.name;
     img.loading='lazy';
     img.decoding='async';
     img.onerror=()=>{
      img.remove();
      const ph=document.createElement('span');
      ph.className='vmap-picker-ph';
      ph.textContent='🗺 '+m.name;
      thumb.append(ph);
     };
     thumb.append(img);
    }

    if(m.difficulty&&DIFF_LABELS[m.difficulty]){
     const tag=document.createElement('span');
     tag.className='vmap-picker-tag vmap-tag-'+m.difficulty;
     tag.textContent=DIFF_LABELS[m.difficulty];
     thumb.append(tag);
    }
    if(m.id===currentId){
     const cur=document.createElement('span');
     cur.className='vmap-picker-cur';
     cur.textContent='Đang chọn';
     thumb.append(cur);
    }

    const info=document.createElement('div');
    info.className='vmap-picker-info';
    const nameEl=document.createElement('strong');
    nameEl.textContent=m.name;
    info.append(nameEl);
    if(m.description){
     const desc=document.createElement('p');
     desc.textContent=m.description;
     info.append(desc);
    }

    card.append(thumb,info);
    frag.append(card);
   }
   grid.replaceChildren(frag);
  }

  search.addEventListener('input',renderGrid);
  dlg.append(head,filters,body);
  dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
  dlg.addEventListener('close',()=>{dlg.remove();if(pickerDialog===dlg)pickerDialog=null});
  document.body.append(dlg);
  pickerDialog=dlg;
  renderGrid();
  dlg.showModal();
  search.focus();
 }

 function create(options={}){
  let visible=false;
  let expanded=false;
  let minimized=false;
  let mapId='straight';
  let loadedMap='';
  let running=false;

  const win=document.createElement('div');
  win.className='vmap-win';
  win.hidden=true;
  win.setAttribute('role','region');
  win.setAttribute('aria-label','Sa bàn RoboCode ảo');

  const head=document.createElement('div');
  head.className='vmap-head';

  const titleWrap=document.createElement('div');
  titleWrap.className='vmap-title';
  const badge=document.createElement('span');
  badge.className='vmap-badge';
  badge.textContent='🗺 RoboCode';
  const mapLabel=document.createElement('strong');
  mapLabel.className='vmap-map-name';
  mapLabel.textContent=mapName(mapId);
  titleWrap.append(badge,mapLabel);

  const actions=document.createElement('div');
  actions.className='vmap-actions';

  const openFull=document.createElement('a');
  openFull.className='vmap-icon-btn';
  openFull.target='_blank';
  openFull.rel='noopener';
  openFull.textContent='↗';
  openFull.title='Mở RoboCode toàn màn hình';
  openFull.setAttribute('aria-label','Mở RoboCode toàn màn hình');

  const expandBtn=document.createElement('button');
  expandBtn.type='button';
  expandBtn.className='vmap-icon-btn';
  expandBtn.textContent='⤢';
  expandBtn.title='Phóng to / Thu nhỏ cửa sổ';
  expandBtn.setAttribute('aria-label','Phóng to / Thu nhỏ cửa sổ');
  expandBtn.onclick=()=>{
   expanded=!expanded;
   minimized=false;
   syncWindowState();
  };

  const minBtn=document.createElement('button');
  minBtn.type='button';
  minBtn.className='vmap-icon-btn';
  minBtn.textContent='−';
  minBtn.title='Thu gọn / Mở lại bản đồ';
  minBtn.setAttribute('aria-label','Thu gọn / Mở lại bản đồ');
  minBtn.onclick=()=>{
   minimized=!minimized;
   syncWindowState();
  };

  actions.append(openFull,expandBtn,minBtn);
  head.append(titleWrap,actions);

  const stage=document.createElement('div');
  stage.className='vmap-stage';

  const iframe=document.createElement('iframe');
  iframe.className='vmap-frame';
  iframe.title='Sa bàn RoboCode 3D';
  iframe.allow='fullscreen';
  stage.append(iframe);

  win.append(head,stage);
  document.body.append(win);

  // Draggable by header (clamped inside viewport)
  let drag=null;
  head.addEventListener('pointerdown',e=>{
   if(e.target.closest('button,a'))return;
   const rect=win.getBoundingClientRect();
   drag={dx:e.clientX-rect.left,dy:e.clientY-rect.top,w:rect.width,h:rect.height};
   win.style.right='auto';
   win.style.bottom='auto';
   win.style.left=rect.left+'px';
   win.style.top=rect.top+'px';
   head.setPointerCapture?.(e.pointerId);
  });
  head.addEventListener('pointermove',e=>{
   if(!drag)return;
   const x=Math.max(6,Math.min(window.innerWidth-drag.w-6,e.clientX-drag.dx));
   const y=Math.max(6,Math.min(window.innerHeight-drag.h-6,e.clientY-drag.dy));
   win.style.left=x+'px';
   win.style.top=y+'px';
  });
  const endDrag=()=>{drag=null};
  head.addEventListener('pointerup',endDrag);
  head.addEventListener('pointercancel',endDrag);

  function syncWindowState(){
   win.classList.toggle('expanded',expanded&&!minimized);
   win.classList.toggle('minimized',minimized);
   expandBtn.textContent=expanded?'⤡':'⤢';
   minBtn.textContent=minimized?'+':'−';
  }

  function loadIframeIfNeeded(){
   if(!visible)return;
   const target=mapId||'straight';
   openFull.href='/blocky?challenge='+encodeURIComponent(target);
   mapLabel.textContent=mapName(target);
   mapLabel.title=mapLabel.textContent;
   if(loadedMap!==target){
    loadedMap=target;
    iframe.src='/blocky/index.html?challenge='+encodeURIComponent(target)+'&stageOnly=1';
   }
  }

  function clickRoboCodeControl(selector){
   try{
    const btn=iframe.contentDocument?.querySelector(selector);
    if(btn&&!btn.disabled)btn.click();
   }catch{}
  }

  const ctrl={
   setVisible(show){
    const next=!!show;
    if(visible===next){
     if(visible)loadIframeIfNeeded();
     return;
    }
    visible=next;
    win.hidden=!visible;
    if(visible){
     loadIframeIfNeeded();
    }else{
     running=false;
     loadedMap='';
     iframe.src='about:blank';
    }
   },
   setMap(id,customBoard){
    const next=id&&id!=='sandbox'?id:'straight';
    if(customBoard&&next.startsWith('custom-'))saveCustomBoard(next,customBoard);
    if(mapId===next&&loadedMap===next&&!customBoard)return;
    mapId=next;
    mapLabel.textContent=mapName(mapId);
    mapLabel.title=mapLabel.textContent;
    openFull.href='/blocky?challenge='+encodeURIComponent(mapId);
    if(visible){
     if(customBoard)loadedMap='';
     loadIframeIfNeeded();
    }
   },
   run(){
    running=true;
    clickRoboCodeControl('button.run-button');
    options.onStateChange?.('running');
   },
   stop(){
    running=false;
    clickRoboCodeControl('button.stop-button');
    options.onStateChange?.('stopped');
   },
   reset(){
    running=false;
    loadedMap='';
    loadIframeIfNeeded();
   },
   isRunning(){return running},
   getMapId(){return mapId},
   _refreshTitle(){
    mapLabel.textContent=mapName(mapId);
    mapLabel.title=mapLabel.textContent;
   },
   destroy(){
    visible=false;
    running=false;
    instances.delete(ctrl);
    iframe.src='about:blank';
    win.remove();
   }
  };

  instances.add(ctrl);
  return ctrl;
 }
})();
