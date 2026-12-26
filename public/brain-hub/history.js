function groupHistory(b){
 const trigger=document.createElement('button');
 trigger.hidden=true;trigger.className='log-open';b.historyButton=trigger;(document.querySelector('#group-picker')||document.querySelector('#switcher')).after(trigger);
 const box=document.createElement('dialog');
 box.className='history';box.setAttribute('aria-label','Nhật ký nhóm '+b.n);
 box.innerHTML='<div class="log-head"><strong>Nhật ký · Nhóm '+b.n+'</strong><button class="halt">Dừng tất cả</button><button class="export">Tải lịch sử</button><button class="close">Đóng ×</button></div><div class="log-body"><div class="timeline"></div><div class="preview"><div class="caption"></div><div class="drawing"></div></div></div>';
 document.body.append(box);box.querySelector('.halt').onclick=()=>document.querySelector('#stop').click();
 const list=box.querySelector('.timeline');
 let selected,renderer,serial=0,chain=Promise.resolve();
 trigger.onclick=()=>{selected=undefined;const label=b.label||('Nhóm '+b.n);box.setAttribute('aria-label','Nhật ký '+label);box.querySelector('.log-head strong').textContent='Nhật ký · '+label;box.showModal();render()};
 box.querySelector('.close').onclick=()=>box.close();
 box.onclose=()=>{serial++;renderer?.remove();renderer=null;list.replaceChildren();box.querySelector('.drawing').replaceChildren()};
 function preview(item){
  selected=item.revision;
  for(const button of list.querySelectorAll('.entry'))button.setAttribute('aria-pressed',String(+button.value===selected));
  const drawing=box.querySelector('.drawing');
  box.querySelector('.caption').textContent='Bản #'+selected+' · '+item.label;
  drawing.textContent='Đang dựng khối lệnh…';
  const ticket=++serial;
  chain=chain.then(async()=>{
   if(ticket!==serial)return;
   if(!renderer){
    renderer=document.createElement('iframe');renderer.inert=true;
    renderer.className='log-renderer';renderer.allow="bluetooth 'none'";
    renderer.src='/editor/index.html?brainBay=coach99&room='+token().slice(0,24);
    box.append(renderer);
   }
   for(let i=0;i<160&&!renderer?.contentWindow?.brainBay?.canvas();i++){
    if(ticket!==serial)return;
    await new Promise(resolve=>setTimeout(resolve,100));
   }
   if(ticket!==serial)return;
   const studio=renderer.contentWindow.brainBay;
   await studio.applyDraft(item.content);
   if(ticket!==serial)return;
   const root=studio.canvas(),bounds=root.getBBox();
   if(!bounds.width){drawing.textContent='Không có khối lệnh';return}
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('viewBox',[bounds.x-18,bounds.y-18,bounds.width+36,bounds.height+36].join(' '));
   svg.style.width=Math.max(220,bounds.width+36)+'px';
   const copy=root.cloneNode(true);copy.removeAttribute('transform');
   const nodes=root.querySelectorAll('*');
   copy.querySelectorAll('*').forEach((el,i)=>{
    const style=renderer.contentWindow.getComputedStyle(nodes[i]);
    for(const key of ['fill','stroke','stroke-width','font-size','font-family','font-weight','text-anchor','visibility','display','opacity'])el.style.setProperty(key,style.getPropertyValue(key));
   });
   copy.querySelectorAll('foreignObject,script,image,use,a').forEach(el=>el.remove());
   svg.append(copy);
   const img=new Image();img.alt='Khối lệnh bản '+selected;
   img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));
   img.width=Math.ceil(bounds.width+36);img.height=Math.ceil(bounds.height+36);
   await img.decode();
   if(ticket===serial)drawing.replaceChildren(img);
  }).catch(()=>{if(ticket===serial)drawing.textContent='Không dựng được hình. Bạn có thể tải bản này về Studio.'});
 }
 let items=[],loading=false,room=b.historyId;
 function parse(item){
  const file=JSON.parse(item.content);
  const xml=new DOMParser().parseFromString(file.workspace,'application/xml');
  const blocks=new Map([...xml.querySelectorAll('block')].map(x=>[x.id||x.getAttribute('id'),x.getAttribute('type')]));
  return {blocks,config:JSON.stringify(file.rconfig),fields:[...xml.querySelectorAll('field')].map(e=>e.textContent).join(' · ')};
 }
 function describe(item,prev){
  const now=parse(item);
  if(!prev)return 'Bản đầu · '+now.blocks.size+' khối';
  const before=parse(prev);
  const diff=(a,b)=>[...a.blocks].filter(([id])=>!b.blocks.has(id)).map(([,name])=>String(name).replace(/^go_/,'').replaceAll('_',' '));
  const added=diff(now,before),removed=diff(before,now);
  const parts=[];
  if(added.length)parts.push('Thêm '+added.length+' · '+added[0]);
  if(removed.length)parts.push('Xóa '+removed.length+' · '+removed[0]);
  if(now.config!==before.config)parts.push('Đổi thiết bị');
  if(!parts.length&&before.fields!==now.fields){
   const a=before.fields.split(' · '),c=now.fields.split(' · ');
   const i=c.findIndex((v,i)=>v!==a[i]);
   parts.push(i<0?'Sửa giá trị':'Sửa '+(a[i]||'—')+' → '+c[i]);
  }
  return parts.join(' / ')||'Di chuyển hoặc ghép khối';
 }
 function download(name,content){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([content],{type:'application/octet-stream'}));
  a.download='Nhom-'+b.n+'-'+name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }
 box.querySelector('.export').onclick=()=>download('lich-su.json',JSON.stringify(items));
 function render(){
  trigger.hidden=!items.length;
  trigger.textContent='◷ Lịch sử · '+items.length+' bản';
  if(!box.open)return;
  const scroll=list.scrollTop;list.replaceChildren();
  for(const item of items.slice().reverse()){
   const row=document.createElement('div'),text=document.createElement('button');text.className='entry';text.value=item.revision;text.onclick=()=>preview(item);text.setAttribute('aria-pressed',String(item.revision===selected));
   text.textContent='#'+item.revision+' · '+new Date(item.at).toLocaleTimeString('vi-VN')+' · '+item.actor+'\n'+item.label;
   const save=document.createElement('button');save.textContent='Tải bản';
   save.onclick=()=>download(item.revision+'.goblocks',item.content);
   row.append(text,save);
   if(item!==items.at(-1)){
    const restore=document.createElement('button');restore.textContent='Khôi phục';
    restore.onclick=async()=>{
     if(b.remote.enabled||b.frame.contentWindow.brainBay?.running()){b.note='Dừng và thu quyền chạy trước khi khôi phục';return}
     if(!confirm('Đưa bản #'+item.revision+' về cả hai máy? Bản hiện tại vẫn còn trong lịch sử.'))return;
     try{
      await api({...b.auth,action:'restore',target:item.revision,revision:items.at(-1).revision});
      b.note='Đã khôi phục bản #'+item.revision;box.close();
     }catch(e){b.note=e.message}
    };
    row.append(restore);
   }
   list.append(row);
  }
  list.scrollTop=scroll;
  if(!items.some(x=>x.revision===selected)&&items.length)preview(items.at(-1));
 }
 async function sync(revision){
  if(!revision||loading||items.at(-1)?.revision===revision)return;
  loading=true;
  const auth=b.auth;
  try{
   const {batch}=await api({...auth,action:'history',after:items.at(-1)?.revision||0});
   if(auth!==b.auth)return;
   for(const item of batch){
    item.label=describe(item,items.at(-1));items.push(item);
   }
   persistSteps(room,b.n,batch).catch(()=>{b.note='Không lưu được lịch sử trên máy. Hãy tải lịch sử trước khi đóng phiên.'});
   render();
   if(batch.length&&items.at(-1).revision<revision)setTimeout(()=>{if(auth===b.auth)sync(revision)},50);
  }catch{b.note='Đang thử tải lại lịch sử'}finally{loading=false}
 }
 return {sync,reset(){room=b.historyId=token();items=[];box.close();list.replaceChildren();trigger.hidden=true},destroy(){box.close();box.remove();trigger.remove()}};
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
