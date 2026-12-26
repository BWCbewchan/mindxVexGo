function groupHistory(b){
 const trigger=document.createElement('button');
 trigger.hidden=true;trigger.className='log-open';b.historyButton=trigger;
 (document.querySelector('#group-picker')||document.querySelector('#switcher')).after(trigger);

 const box=document.createElement('dialog');
 box.className='history';
 box.setAttribute('aria-label','Nhật ký nhóm '+b.n);
 box.innerHTML=
  '<div class="log-head">'
  +'<div class="log-title"><strong>Nhật ký</strong><span class="log-badge">0 bản</span></div>'
  +'<div class="log-filters" role="group" aria-label="Lọc theo người sửa">'
   +'<button type="button" data-actor="all" aria-pressed="true">Tất cả</button>'
   +'<button type="button" data-actor="student" aria-pressed="false">Học viên</button>'
   +'<button type="button" data-actor="teacher" aria-pressed="false">Giáo viên</button>'
  +'</div>'
  +'<div class="log-head-actions">'
   +'<button type="button" class="export">↓ Tải lịch sử</button>'
   +'<button type="button" class="halt">■ Dừng tất cả</button>'
   +'<button type="button" class="close">Đóng ×</button>'
  +'</div>'
  +'</div>'
  +'<div class="log-body">'
   +'<div class="timeline" role="list"></div>'
   +'<div class="preview">'
    +'<div class="preview-bar">'
     +'<div class="caption"></div>'
     +'<div class="preview-tools">'
      +'<button type="button" class="zoom-out" title="Thu nhỏ">−</button>'
      +'<button type="button" class="zoom-fit" title="Vừa khung">Vừa</button>'
      +'<button type="button" class="zoom-in" title="Phóng to">+</button>'
      +'<button type="button" class="act-save">↓ Tải .goblocks</button>'
      +'<button type="button" class="act-restore" hidden>↺ Khôi phục</button>'
     +'</div>'
    +'</div>'
    +'<div class="drawing"></div>'
   +'</div>'
  +'</div>';
 document.body.append(box);

 const list=box.querySelector('.timeline');
 const badge=box.querySelector('.log-badge');
 const titleEl=box.querySelector('.log-title strong');
 const captionEl=box.querySelector('.caption');
 const drawing=box.querySelector('.drawing');
 const saveActiveBtn=box.querySelector('.act-save');
 const restoreActiveBtn=box.querySelector('.act-restore');
 const filterBtns=Array.from(box.querySelectorAll('.log-filters button'));

 let items=[],loading=false,room=b.historyId;
 let selected,renderer,serial=0,chain=Promise.resolve();
 let actorFilter='all',zoom=1;
 const svgCache=new Map();

 box.querySelector('.halt').onclick=()=>document.querySelector('#stop')?.click();
 box.querySelector('.close').onclick=()=>box.close();
 box.addEventListener('click',e=>{if(e.target===box)box.close()});
 box.onclose=()=>{
  serial++;
  renderer?.remove();renderer=null;
  list.replaceChildren();
  drawing.replaceChildren();
 };

 for(const btn of filterBtns){
  btn.onclick=()=>{
   actorFilter=btn.dataset.actor;
   for(const x of filterBtns)x.setAttribute('aria-pressed',String(x===btn));
   render();
  };
 }

 function applyZoom(){
  const img=drawing.querySelector('img');
  if(!img)return;
  if(zoom===0){
   img.style.width='auto';
   img.style.maxWidth='100%';
   img.style.maxHeight='100%';
  }else{
   img.style.maxWidth='none';
   img.style.maxHeight='none';
   const baseW=Number(img.dataset.w)||360;
   img.style.width=Math.round(baseW*zoom)+'px';
  }
 }
 box.querySelector('.zoom-out').onclick=()=>{zoom=Math.max(0.4,(zoom||1)-0.2);applyZoom()};
 box.querySelector('.zoom-in').onclick=()=>{zoom=Math.min(2.4,(zoom||1)+0.2);applyZoom()};
 box.querySelector('.zoom-fit').onclick=()=>{zoom=0;applyZoom()};

 function actorKind(actor){
  const s=String(actor||'');
  if(/học viên/i.test(s))return 'student';
  if(/giáo viên/i.test(s))return 'teacher';
  return 'system';
 }

 function serializeCanvas(win,root){
  const bounds=root.getBBox();
  if(!bounds||bounds.width<=0||bounds.height<=0)return null;
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox',[bounds.x-18,bounds.y-18,bounds.width+36,bounds.height+36].join(' '));
  const w=Math.ceil(bounds.width+36),h=Math.ceil(bounds.height+36);
  svg.setAttribute('width',String(w));
  svg.setAttribute('height',String(h));
  const copy=root.cloneNode(true);
  copy.removeAttribute('transform');
  const nodes=root.querySelectorAll('*');
  copy.querySelectorAll('*').forEach((el,i)=>{
   const style=win.getComputedStyle(nodes[i]);
   for(const key of ['fill','stroke','stroke-width','font-size','font-family','font-weight','text-anchor','visibility','display','opacity']){
    el.style.setProperty(key,style.getPropertyValue(key));
   }
  });
  copy.querySelectorAll('foreignObject,script,image,use,a').forEach(el=>el.remove());
  svg.append(copy);
  return {
   src:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg)),
   w,h
  };
 }

 function tryFastLiveSnapshot(item){
  try{
   const activeFrame=(b.paired&&b.room)?b.room.querySelector('iframe'):b.frame;
   const win=activeFrame?.contentWindow;
   const studio=win?.brainBay;
   if(studio?.canvas?.()&&studio.draft?.()===item.content){
    return serializeCanvas(win,studio.canvas());
   }
  }catch{}
  return null;
 }

 function showSnapshot(snap,rev){
  if(!snap){
   drawing.innerHTML='<div class="log-empty">Không có khối lệnh trong bản này.</div>';
   return;
  }
  const img=new Image();
  img.alt='Khối lệnh bản #'+rev;
  img.src=snap.src;
  img.dataset.w=String(snap.w);
  img.dataset.h=String(snap.h);
  drawing.replaceChildren(img);
  applyZoom();
 }

 function download(name,content){
  const safe=(b.label||('Nhom-'+b.n)).replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF_-]+/g,'-');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([content],{type:'application/octet-stream'}));
  a.download=safe+'-'+name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }

 async function doRestore(item){
  if(b.remote?.enabled||b.frame.contentWindow?.brainBay?.running?.()){
   b.note='Dừng và thu quyền chạy trước khi khôi phục';
   return;
  }
  if(!confirm('Đưa bản #'+item.revision+' về cả hai máy? Bản hiện tại vẫn còn trong lịch sử.'))return;
  try{
   await api({...b.auth,action:'restore',target:item.revision,revision:items.at(-1).revision});
   b.note='Đã khôi phục bản #'+item.revision;
   box.close();
  }catch(e){b.note=e.message}
 }

 function preview(item){
  selected=item.revision;
  for(const el of list.querySelectorAll('.tl-item')){
   el.classList.toggle('active',Number(el.dataset.rev)===selected);
   el.querySelector('.entry')?.setAttribute('aria-pressed',String(Number(el.dataset.rev)===selected));
  }
  const kind=actorKind(item.actor);
  captionEl.innerHTML='';
  const revTag=document.createElement('span');revTag.className='log-rev';revTag.textContent='#'+selected;
  const actorTag=document.createElement('span');actorTag.className='log-actor log-actor-'+kind;actorTag.textContent=item.actor||'Hệ thống';
  const timeTag=document.createElement('span');timeTag.className='log-time';timeTag.textContent=new Date(item.at).toLocaleTimeString('vi-VN',{hour12:false});
  const descTag=document.createElement('span');descTag.className='log-desc';descTag.textContent=item.label;
  captionEl.append(revTag,actorTag,timeTag,descTag);

  saveActiveBtn.onclick=()=>download(item.revision+'.goblocks',item.content);
  const isLatest=item===items.at(-1);
  restoreActiveBtn.hidden=isLatest;
  restoreActiveBtn.onclick=()=>doRestore(item);

  zoom=0;
  if(svgCache.has(item.revision)){
   showSnapshot(svgCache.get(item.revision),selected);
   return;
  }
  const fast=tryFastLiveSnapshot(item);
  if(fast){
   svgCache.set(item.revision,fast);
   showSnapshot(fast,selected);
   return;
  }

  drawing.innerHTML='<div class="log-loading"><span class="log-spinner"></span>Đang dựng khối lệnh bản #'+selected+'…</div>';
  const ticket=++serial;
  chain=chain.then(async()=>{
   if(ticket!==serial||!box.open)return;
   if(!renderer){
    renderer=document.createElement('iframe');
    renderer.inert=true;
    renderer.className='log-renderer';
    renderer.allow="bluetooth 'none'";
    renderer.src='/editor/index.html?brainBay=coach99&room='+token().slice(0,24);
    box.append(renderer);
   }
   for(let i=0;i<160&&!renderer?.contentWindow?.brainBay?.canvas?.();i++){
    if(ticket!==serial||!box.open)return;
    await new Promise(resolve=>setTimeout(resolve,80));
   }
   if(ticket!==serial||!box.open)return;
   const studio=renderer.contentWindow?.brainBay;
   await studio.applyDraft(item.content);
   if(ticket!==serial||!box.open)return;
   const snap=serializeCanvas(renderer.contentWindow,studio.canvas());
   svgCache.set(item.revision,snap);
   if(ticket===serial&&box.open)showSnapshot(snap,selected);
  }).catch(()=>{
   if(ticket===serial&&box.open){
    drawing.innerHTML='<div class="log-empty">Không dựng được hình. Bạn vẫn có thể bấm <b>↓ Tải .goblocks</b> ở trên.</div>';
   }
  });
 }

 function parse(item){
  let file=null;
  try{file=JSON.parse(item.content)}catch{return}
  const xml=new DOMParser().parseFromString(file.workspace,'application/xml');
  const blocks=new Map([...xml.querySelectorAll('block')].map(x=>[x.id||x.getAttribute('id'),x.getAttribute('type')]));
  return {blocks,config:JSON.stringify(file.rconfig),fields:[...xml.querySelectorAll('field')].map(e=>e.textContent).join(' · ')};
 }

 function describe(item,prev){
  const now=parse(item);
  item.blockCount=now.blocks.size;
  if(!prev)return 'Bản đầu · '+now.blocks.size+' khối';
  const before=parse(prev);
  const diff=(a,b)=>[...a.blocks].filter(([id])=>!b.blocks.has(id)).map(([,name])=>String(name).replace(/^go_/,'').replaceAll('_',' '));
  const added=diff(now,before),removed=diff(before,now);
  const parts=[];
  if(added.length)parts.push('+ Thêm '+added.length+' ('+added[0]+')');
  if(removed.length)parts.push('− Xóa '+removed.length+' ('+removed[0]+')');
  if(now.config!==before.config)parts.push('Đổi thiết bị');
  if(!parts.length&&before.fields!==now.fields){
   const a=before.fields.split(' · '),c=now.fields.split(' · ');
   const i=c.findIndex((v,idx)=>v!==a[idx]);
   parts.push(i<0?'Sửa giá trị':'Sửa '+(a[i]||'—')+' → '+c[i]);
  }
  return parts.join(' · ')||'Di chuyển hoặc ghép khối';
 }

 box.querySelector('.export').onclick=()=>download('lich-su.json',JSON.stringify(items));

 trigger.onclick=()=>{
  selected=undefined;
  actorFilter='all';
  for(const x of filterBtns)x.setAttribute('aria-pressed',String(x.dataset.actor==='all'));
  const label=b.label||('Nhóm '+b.n);
  box.setAttribute('aria-label','Nhật ký '+label);
  titleEl.textContent='◷ Nhật ký · '+label;
  box.showModal();
  render();
 };

 function render(){
  trigger.hidden=!items.length;
  trigger.textContent='◷ Lịch sử · '+items.length+' bản';
  badge.textContent=items.length+' bản';
  if(!box.open)return;
  const scroll=list.scrollTop;
  const filtered=items.slice().reverse().filter(item=>{
   if(actorFilter==='all')return true;
   return actorKind(item.actor)===actorFilter;
  });
  if(!filtered.length){
   list.innerHTML='<div class="log-empty">Chưa có bản ghi nào khớp bộ lọc.</div>';
   return;
  }
  const frag=document.createDocumentFragment();
  for(const item of filtered){
   const kind=actorKind(item.actor);
   const isLatest=item===items.at(-1);
   const row=document.createElement('div');
   row.className='tl-item'+(item.revision===selected?' active':'');
   row.dataset.rev=String(item.revision);
   row.setAttribute('role','listitem');

   const entry=document.createElement('button');
   entry.type='button';
   entry.className='entry';
   entry.value=String(item.revision);
   entry.setAttribute('aria-pressed',String(item.revision===selected));
   entry.onclick=()=>preview(item);

   const top=document.createElement('div');
   top.className='tl-top';
   const rev=document.createElement('span');rev.className='log-rev';rev.textContent='#'+item.revision;
   const actor=document.createElement('span');actor.className='log-actor log-actor-'+kind;actor.textContent=item.actor||'Hệ thống';
   const time=document.createElement('span');time.className='log-time';time.textContent=new Date(item.at).toLocaleTimeString('vi-VN',{hour12:false});
   top.append(rev,actor,time);

   const summary=document.createElement('div');
   summary.className='tl-summary';
   summary.textContent=item.label;

   const meta=document.createElement('div');
   meta.className='tl-meta';
   const blocks=document.createElement('span');
   blocks.textContent=(item.blockCount??'—')+' khối';
   meta.append(blocks);
   if(isLatest){
    const cur=document.createElement('span');cur.className='tl-latest';cur.textContent='Hiện tại';
    meta.append(cur);
   }

   entry.append(top,summary,meta);
   row.append(entry);
   frag.append(row);
  }
  list.replaceChildren(frag);
  list.scrollTop=scroll;
  if(!filtered.some(x=>x.revision===selected)&&filtered.length)preview(filtered[0]);
 }

 async function sync(revision){
  if(!revision||loading||items.at(-1)?.revision===revision)return;
  loading=true;
  const auth=b.auth;
  try{
   const {batch}=await api({...auth,action:'history',after:items.at(-1)?.revision||0});
   if(auth!==b.auth)return;
   for(const item of batch){
    item.label=describe(item,items.at(-1));
    items.push(item);
   }
   persistSteps(room,b.n,batch).catch(()=>{b.note='Không lưu được lịch sử trên máy. Hãy tải lịch sử trước khi đóng phiên.'});
   render();
   if(batch.length&&items.at(-1).revision<revision)setTimeout(()=>{if(auth===b.auth)sync(revision)},50);
  }catch{b.note='Đang thử tải lại lịch sử'}finally{loading=false}
 }

 return {
  sync,
  reset(){room=b.historyId=token();items=[];svgCache.clear();box.close();list.replaceChildren();trigger.hidden=true},
  destroy(){svgCache.clear();box.close();box.remove();trigger.remove()}
 };
}

const archiveDB=new Promise((resolve,reject)=>{
 const open=indexedDB.open('mindx-brain-lessons',1);
 open.onupgradeneeded=()=>{
  const db=open.result;
  db.createObjectStore('sessions',{keyPath:'id'}).createIndex('at','at');
  db.createObjectStore('steps',{keyPath:['room','revision']}).createIndex('at','at');
 };
 open.onsuccess=()=>resolve(open.result);
 open.onerror=()=>reject(open.error);
});
function requestValue(req){
 return new Promise((resolve,reject)=>{
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
 });
}
async function persistSteps(id,group,batch){
 if(!batch.length)return;
 const db=await archiveDB;
 const tx=db.transaction(['sessions','steps'],'readwrite');
 tx.objectStore('sessions').put({id,group,at:batch.at(-1).at});
 for(const step of batch)tx.objectStore('steps').put({...step,room:id});
 await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});
}
archiveDB.then(db=>{
 for(const name of ['sessions','steps']){
  const old=IDBKeyRange.upperBound(Date.now()-30*86400000);
  const req=db.transaction(name,'readwrite').objectStore(name).index('at').openCursor(old);
  req.onsuccess=()=>{const cursor=req.result;if(cursor){cursor.delete();cursor.continue()}};
 }
}).catch(()=>{});
function setupArchive(){
 const box=document.querySelector('#archive'),picker=box.querySelector('select'),list=box.querySelector('div');
 const fail=()=>{list.textContent='Không đọc được bộ nhớ trình duyệt.'};
 box.ontoggle=async()=>{
  if(!box.open)return;
  try{
   const db=await archiveDB;
   const sessions=await requestValue(db.transaction('sessions').objectStore('sessions').index('at').getAll());
   picker.replaceChildren();
   for(const s of sessions.reverse())picker.add(new Option('Nhóm '+s.group+' · '+new Date(s.at).toLocaleString('vi-VN'),s.id));
   await picker.onchange();
  }catch{fail()}
 };
 picker.onchange=async()=>{
  try{
   const db=await archiveDB,id=picker.value;
   if(!id){list.textContent='Chưa có bản ghi';return}
   const range=IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]);
   const entries=await requestValue(db.transaction('steps').objectStore('steps').getAll(range));
   if(picker.value!==id)return;
   list.replaceChildren();
   for(const item of entries.reverse()){
    const btn=document.createElement('button');
    btn.textContent='#'+item.revision+' · '+new Date(item.at).toLocaleTimeString('vi-VN')+' · '+item.actor+'\n'+item.label+' ↓';
    btn.title='Tải bản .goblocks';
    btn.onclick=()=>{
     const a=document.createElement('a');
     a.href=URL.createObjectURL(new Blob([item.content],{type:'application/octet-stream'}));
     a.download='Studio-'+item.at+'-'+item.revision+'.goblocks';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    };
    list.append(btn);
   }
  }catch{fail()}
 };
}
setupArchive();
