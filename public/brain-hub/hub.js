const $=q=>document.querySelector(q);
async function api(data){
 const r=await fetch('/studio/relay',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout?.(8000)});
 if(!r.ok)throw Error(({403:'Mã đã ghép hoặc không có quyền',409:'Giáo viên chưa xử lý bài trước',410:'Phiên hết hạn, hãy quét QR mới',503:'Hãy kết nối laptop với Wi-Fi hoặc LAN của lớp',412:'Bài hoặc quyền chạy đã thay đổi. Kiểm tra lại.',413:'Bài quá lớn',422:'Không đúng định dạng VEX GO'})[r.status]||'Trạm không khả dụng');
 return r.json()
}
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('');
if(document.body.classList.contains('student')){
 window.addEventListener('hashchange',()=>location.reload());
 const key=location.hash.slice(1),client=localStorage.getItem('paired:'+key)||sessionStorage.getItem('paired:'+key)||token();
 localStorage.setItem('paired:'+key,client);
 const msg=$('span'),frame=$('iframe');
 let session,disconnected=false;
 const room=localStorage.getItem('room:'+key)||sessionStorage.getItem('room:'+key)||token().slice(0,24);
 localStorage.setItem('room:'+key,room);
 function leaveStudio(reason){
  if(disconnected)return;
  disconnected=true;
  session?.close();
  frame.hidden=true;
  frame.src='about:blank';
  frame.remove();
  localStorage.removeItem('paired:'+key);
  localStorage.removeItem('room:'+key);
  localStorage.removeItem('brain-pending:'+key+':student');
  sessionStorage.removeItem('paired:'+key);
  sessionStorage.removeItem('room:'+key);
  const run=$('#run'),halt=$('#halt'),out=$('.remote output');
  if(run)run.disabled=true;
  if(halt)halt.disabled=true;
  if(out)out.textContent='Đã ngắt kết nối';
  msg.textContent='Phiên đã kết thúc';
  if(!$('.student-ended')){
   const screen=document.createElement('div');
   screen.className='student-ended';
   screen.setAttribute('role','status');
   const card=document.createElement('div');
   card.className='student-ended-card';
   const icon=document.createElement('div');
   icon.className='student-ended-icon';
   icon.textContent='✕';
   const title=document.createElement('h1');
   title.textContent='Đã ngắt kết nối khỏi nhóm';
   const detail=document.createElement('p');
   detail.textContent=(reason&&/không có quyền/.test(reason))
    ?'Mã QR này đã được máy khác sử dụng hoặc không hợp lệ. Hãy hỏi giáo viên để nhận mã QR mới.'
    :'Giáo viên đã ngắt kết nối phiên này. Bạn đã thoát khỏi Studio — hãy quét mã QR mới để vào lại nhóm.';
   const home=document.createElement('a');
   home.href='/';
   home.textContent='Về trang chủ';
   card.append(icon,title,detail,home);
   screen.append(card);
   document.body.append(screen);
  }
 }
 async function pair(){
  try{
   await api({action:'pair',key,client});
   if(disconnected)return;
   msg.textContent='Đã ghép · Đang mở Studio';
   frame.src='/editor/index.html?brainBay=student&room='+room;
   session=collaborate(frame,{key,client},msg,leaveStudio);
   studentControls({key,client},session,leaveStudio);
  }catch(e){
   msg.textContent=e.message;
   if(/hết hạn|không có quyền/.test(e.message)){
    leaveStudio(e.message);
   }else{
    msg.textContent='Đang thử lại · Kiểm tra Wi-Fi của lớp';
    setTimeout(pair,2200);
   }
  }
 }
 pair();
}else{
 const bays=[],msg=$('#notice');
 function stop(b){
  b.remote?.revoke();
  try{b.frame.contentWindow.brainBay.stop();b.note='Đã yêu cầu dừng · Kiểm tra robot'}catch{b.note='Không xác nhận được · Kiểm tra robot'}
 }
 const toggle=$('#toggle'),backdrop=$('#sidebar-backdrop'),narrow=matchMedia('(max-width:1060px)');
 function syncBackdrop(){
  if(backdrop)backdrop.hidden=document.body.classList.contains('compact')||!narrow.matches;
 }
 function expand(open){
  document.body.classList.toggle('compact',!open);
  toggle.setAttribute('aria-expanded',String(open));
  toggle.querySelector('span').textContent=open?'Thu gọn trạm':'Mở trạm';
  toggle.title=(open?'Thu gọn':'Mở rộng')+' trạm giáo viên';
  toggle.setAttribute('aria-label',toggle.title);
  syncBackdrop();
  if(!open&&$('#groups').contains(document.activeElement))toggle.focus();
 }
 if(backdrop)backdrop.onclick=()=>expand(false);
 expand(true);
 $('#collapse').onclick=()=>expand(false);
 const full=$('#fullscreen');
 full.hidden=!document.fullscreenEnabled;
 full.onclick=async()=>{
  try{
   if(document.fullscreenElement)await document.exitFullscreen();
   else await document.documentElement.requestFullscreen();
  }catch{msg.textContent='Trình duyệt chưa cho phép toàn màn hình.';expand(true)}
 };
 document.addEventListener('fullscreenchange',()=>{
  full.title=document.fullscreenElement?'Thoát toàn màn hình':'Toàn màn hình';
  full.setAttribute('aria-label',full.title);
  full.textContent=document.fullscreenElement?'⤢':'⛶';
 });
 toggle.onclick=()=>expand(document.body.classList.contains('compact'));
 const groupPicker=$('#group-picker'),groupTrigger=$('#group-trigger'),groupPopover=$('#group-popover'),groupPrev=$('#group-prev'),groupNext=$('#group-next');
 function setPickerOpen(open){
  if(!groupPopover||!groupTrigger)return;
  groupPopover.hidden=!open;
  groupTrigger.setAttribute('aria-expanded',String(open));
 }
 function updateGroupPicker(){
  if(!groupTrigger)return;
  const active=bays.find(x=>x.row.classList.contains('active'))||bays[0];
  const label=groupTrigger.querySelector('.gp-label');
  const meta=groupTrigger.querySelector('.gp-meta');
  const alertEl=groupTrigger.querySelector('.gp-alert');
  if(label)label.textContent=active?(active.label||('Nhóm '+active.n)):'Chưa có nhóm';
  if(meta)meta.textContent=bays.length+' nhóm';
  groupTrigger.classList.toggle('online',!!active?.connected);
  groupTrigger.classList.toggle('student',!active?.connected&&!!active?.online);
  let alertCount=0;
  for(const x of bays){
   if(x.chip?.querySelector('em')?.textContent)alertCount++;
  }
  if(alertEl){
   alertEl.hidden=!alertCount;
   if(alertCount){
    alertEl.textContent='⚠ '+alertCount;
    alertEl.title=alertCount+' nhóm có cảnh báo';
   }
  }
  if(groupPrev)groupPrev.disabled=bays.length<=1;
  if(groupNext)groupNext.disabled=bays.length<=1;
  const summary=groupPopover?.querySelector('.gp-pop-summary');
  if(summary){
   const onlineBrains=bays.filter(x=>x.connected).length;
   summary.textContent=onlineBrains+'/'+bays.length+' Brain'+(alertCount?' · '+alertCount+' cảnh báo':'');
  }
 }
 function stepGroup(delta){
  if(bays.length<=1)return;
  const cur=bays.findIndex(x=>x.row.classList.contains('active'));
  const next=(cur<0?0:(cur+delta+bays.length)%bays.length);
  const target=bays[next];
  if(!target)return;
  select(target);
  if(target.auth)sync(target);
  target.row.scrollIntoView({block:'nearest'});
 }
 if(groupTrigger)groupTrigger.onclick=()=>setPickerOpen(groupPopover.hidden);
 if(groupPrev)groupPrev.onclick=()=>{setPickerOpen(false);stepGroup(-1)};
 if(groupNext)groupNext.onclick=()=>{setPickerOpen(false);stepGroup(1)};
 groupPopover?.querySelector('.gp-pop-overview')?.addEventListener('click',()=>{
  setPickerOpen(false);
  window.brainOverview?.open();
 });
 document.addEventListener('pointerdown',e=>{
  if(groupPopover&&!groupPopover.hidden&&groupPicker&&!groupPicker.contains(e.target))setPickerOpen(false);
 });
 document.addEventListener('keydown',e=>{
  if(e.altKey&&!e.ctrlKey&&!e.metaKey&&(e.key==='['||e.key===']')){
   e.preventDefault();
   setPickerOpen(false);
   stepGroup(e.key==='['?-1:1);
   return;
  }
  if(e.key!=='Escape')return;
  if(groupPopover&&!groupPopover.hidden){setPickerOpen(false);groupTrigger?.focus();return}
  if(window.brainOverview?.isOpen()){window.brainOverview.close();return}
  if(!document.querySelector('dialog[open]'))expand(false);
 });
 let address=sessionStorage.getItem('classroom-network')||'';
 const live=$('#live');
 narrow.addEventListener('change',event=>{
  if(event.matches&&!live.hidden&&!$('#pair a'))expand(false);
  syncBackdrop();
 });
 const storageKey='mindx-go-class-v1';
 let restoring=true,ended=false,ending=false;
 let lesson=token().slice(0,24);
 const draftKey=n=>storageKey+':'+lesson+':'+n;
 function saveClass(){
  if(restoring||ended)return;
  try{
   localStorage.setItem(storageKey,JSON.stringify({lesson,
    active:bays.findIndex(b=>b.row.classList.contains('active')),
    compact:document.body.classList.contains('compact'),
    groups:bays.map(b=>({n:b.n,name:b.customName||'',auth:b.auth,historyId:b.historyId}))
   }));
  }catch{msg.textContent='Không lưu được phiên lớp. Hãy tải bài trước khi tải lại.'}
 }
 function captureLocal(){
  if(ended)return;
  for(const b of bays){
   try{
    const studio=b.frame.contentWindow.brainBay;
    if(!b.loadingLocal&&studio?.canvas())localStorage.setItem(draftKey(b.n),studio.draft());
   }catch{b.note='Không lưu được bản Studio trên máy'}
  }
  saveClass();
 }
 async function resume(b){
  const auth=b.auth;
  await sync(b);
  if(b.auth!==auth||b.paired)return;
  try{
   const qr=await api({...auth,action:'network',address});
   if(b.auth!==auth||b.paired)return;
   b.urls=qr.urls;b.networks=qr.networks;
   if(b.row.classList.contains('active'))select(b);
  }catch{b.note='Chưa lấy lại được QR. Kiểm tra mạng lớp.'}
 }
 function draw(b){
  if(!b.row.classList.contains('active'))return;
  // A paired group has one visible workspace. Its hardware frame stays mounted for BLE.
  b.watch=!!(b.paired||b.resuming);
  live.hidden=!b.watch;
  b.frame.inert=!!b.loadingLocal||!!b.watch||b.remote?.enabled;
  for(const x of bays)if(x.room)x.room.hidden=x!==b;
  if(live.hidden)return;
  if(live.dataset.group!==String(b.n)){
   live.dataset.group=String(b.n);
   $('#teacher-run').disabled=true;
   $('#teacher-status').textContent='Đang kiểm tra Brain';
   $('#teacher-stop').onclick=()=>stop(b);
   $('#teacher-run').onclick=()=>b.runFromTeacher?.();
  }
  const info=live.querySelector('strong');
  info.textContent=b.label+' · '+(b.resuming?'Đang nối lại phiên lớp…':!b.seen?'Chờ học viên mở bài…':b.online?'Đang cùng sửa':'Học viên mất kết nối');
  info.parentElement.hidden=!!(b.seen&&b.online);
  if(!b.seen)return;
  if(!b.room){
   const room=document.createElement('div');
   room.className='shared';
   const status=document.createElement('div'),editor=document.createElement('iframe');
   editor.title='Cùng sửa bài nhóm '+b.n;
   editor.allow="bluetooth 'none'";
   editor.src='/editor/index.html?brainBay=coach'+b.n+'&room='+token().slice(0,24);
   room.append(status,editor);
   live.querySelector('.paper').append(room);
   b.room=room;
   b.session=collaborate(editor,b.auth,status);
  }
 }
 function resetLive(b){
  try{
   const sharedDraft=b.room?.querySelector('iframe')?.contentWindow?.brainBay?.draft?.();
   const localStudio=b.frame?.contentWindow?.brainBay;
   if(sharedDraft&&localStudio?.canvas?.()&&localStudio?.applyDraft){
    localStudio.applyDraft(sharedDraft).catch(()=>{});
    localStorage.setItem(draftKey(b.n),sharedDraft);
   }
  }catch{}
  b.remote?.revoke();
  b.log?.reset();
  b.session?.close();b.room?.remove();b.room=null;b.session=null;
  Object.assign(b,{paired:false,watch:false,online:false,seen:false,resuming:false});
  draw(b);
 }
 function select(b){
  const wasActive=b.row.classList.contains('active');
  $('#current').textContent=b.label;

  for(const x of bays){
   x.frame.classList.toggle('active',x===b);
   x.row.classList.toggle('active',x===b);
   x.historyButton.classList.toggle('current',x===b);
   x.chip.setAttribute('aria-pressed',String(x===b));
   if(x!==b&&x.panel)x.panel.open=false;
  }
  if(!wasActive&&b.panel&&bays.length<=2)b.panel.open=true;
  $('#pair').replaceChildren();
  draw(b);
  saveClass();b.session?.refresh();
  updateGroupPicker();
  window.brainOverview?.sync();
  if(b.paired)return;
  for(const item of (b.urls||[]).slice(0,1)){
   const title=document.createElement('strong');
   title.textContent='Quét để vào '+b.label;
   $('#pair').append(title);
   if(b.networks?.length>1){
    const picker=document.createElement('select');
    picker.setAttribute('aria-label','Mạng lớp học');
    for(const net of b.networks)picker.add(new Option(net.name+' · '+net.address,net.address));
    picker.value=new URL(item.url).hostname;
    picker.onchange=async()=>{
     picker.disabled=true;
     const auth=b.auth;
     try{
      const result=await api({...auth,action:'network',address:picker.value});
      if(auth!==b.auth)return;
      if(!result.urls.length)throw Error('Kiểm tra lại mạng lớp học');
      b.urls=result.urls;b.networks=result.networks;
      address=new URL(b.urls[0].url).hostname;
      sessionStorage.setItem('classroom-network',address);
      if(b.row.classList.contains('active'))select(b);
     }catch(e){msg.textContent=e.message;picker.value=new URL(item.url).hostname}
     finally{picker.disabled=false}
    };
    $('#pair').append(picker);
   }
   const a=document.createElement('a'),img=new Image();
   a.href=item.url;a.target='_blank';a.rel='noopener';img.src=item.qr;img.alt='QR nhóm '+b.n;
   a.append(img,'Mở Studio '+b.label+' · '+new URL(item.url).hostname);$('#pair').append(a);const hide=document.createElement('button');hide.textContent='Ẩn mã';hide.onclick=()=>$('#pair').replaceChildren();$('#pair').append(hide)
  }
 }
 async function sync(b){
  if(!b.auth||b.busy)return;b.busy=true;
  const auth=b.auth;
  try{
   const s=await api({...auth,action:'read'});
   if(auth!==b.auth)return;
   if(b.resuming){
    b.resuming=false;
    if(s.paired&&s.revision)b.seen=true;
   }
   b.id=s.id;b.log.sync(s.revision);
   b.paired=s.paired;b.online=s.online;
   if(s.paired&&b.row.classList.contains('active')&&$('#pair').childElementCount)$('#pair').replaceChildren();

   if(s.paired&&s.revision&&!b.seen){
    b.seen=true;
    if(b.row.classList.contains('active')&&matchMedia('(max-width:1060px)').matches)expand(false);
   }
   b.network=(s.online?'Học viên đã kết nối Studio':s.paired?(b.seen?'Học viên mất kết nối':'Đã quét QR · Đợi Studio'):'Chờ quét QR')+(s.id?' · Có bản lưu cũ':'');
   draw(b);
  }catch(e){if(auth!==b.auth)return;b.online=false;draw(b);b.network=e.message;if(e.message.startsWith('Phiên hết hạn')){b.id=null;resetLive(b);b.auth=null;saveClass();b.urls=[];b.row.querySelector('.qr').textContent='QR nhóm';if(b.row.classList.contains('active'))select(b)}}finally{b.busy=false}
 }
 function nextGroupNumber(){
  for(let i=1;i<=12;i++)if(!bays.some(x=>x.n===i))return i;
  return bays.length+1;
 }
 function updateRemoveButtons(){
  const single=bays.length<=1;
  for(const x of bays){
   if(x.removeBtn){
    x.removeBtn.hidden=single;
    x.removeBtn.disabled=ending||ended||single||!!x.removing;
   }
  }
  $('#add').disabled=ending||ended||bays.length>=12;
 }
 async function removeBay(b){
  if(ending||ended||bays.length<=1||b.removing)return;
  const warn=(b.connected||b.paired||b.auth)
   ?'Xóa '+b.label+'? Kết nối Brain và mã QR của nhóm này sẽ bị ngắt. Bản lưu trong Lịch sử trên laptop vẫn giữ được.'
   :'Xóa '+b.label+'?';
  if(!confirm(warn))return;
  b.removing=true;
  updateRemoveButtons();
  b.disableAuto?.();
  stop(b);
  try{await b.frame.contentWindow?.brainBay?.disconnect()}catch{}
  if(b.auth){
   await api({...b.auth,action:'close'}).catch(()=>{});
   b.auth=null;
  }
  resetLive(b);
  const idx=bays.indexOf(b);
  const wasActive=b.row.classList.contains('active');
  b.log?.destroy?.();
  b.chip.remove();
  b.row.remove();
  b.frame.remove();
  localStorage.removeItem(draftKey(b.n));
  sessionStorage.removeItem(storageKey+':'+b.n);
  if(idx>=0)bays.splice(idx,1);
  document.body.classList.toggle('many-groups',bays.length>=4);
  if(wasActive&&bays.length)select(bays[Math.min(idx,bays.length-1)]);
  $('#count').textContent=bays.filter(x=>x.connected).length+'/'+bays.length+' Brain';
  updateRemoveButtons();
  updateGroupPicker();
  saveClass();
  window.brainOverview?.sync();
 }
 function applyBayLabel(b){
  b.label=b.customName||('Nhóm '+b.n);
  if(b.tabBtn)b.tabBtn.textContent=b.label;
  if(b.chipLabel)b.chipLabel.textContent=b.label;
  if(b.frame)b.frame.title='Studio '+b.label;
  if(b.removeBtn){b.removeBtn.title='Xóa '+b.label;b.removeBtn.setAttribute('aria-label','Xóa '+b.label)}
 }
 function renameBay(b,rawValue){
  if(ending||ended||b.removing||typeof rawValue!=='string')return;
  const cleaned=rawValue.trim().replace(/\s+/g,' ').slice(0,32);
  b.customName=(!cleaned||cleaned==='Nhóm '+b.n)?'':cleaned;
  applyBayLabel(b);
  if(b.row.classList.contains('active')){
   $('#current').textContent=b.label;
   const pairTitle=$('#pair strong');
   if(pairTitle)pairTitle.textContent='Quét để vào '+b.label;
   draw(b);
  }
  updateGroupPicker();
  saveClass();
  window.brainOverview?.sync();
 }
 function editSidebarName(b){
  const tab=b.tabBtn;
  if(!tab||ending||ended||b.removing||b.row.querySelector('input.inline-name-edit'))return;
  const input=document.createElement('input');
  input.type='text';
  input.className='inline-name-edit';
  input.maxLength=32;
  input.value=b.customName||b.label;
  input.placeholder='Nhóm '+b.n;
  input.setAttribute('aria-label','Sửa tên nhóm');
  let done=false;
  const finish=commit=>{
   if(done)return;
   done=true;
   const val=input.value;
   input.replaceWith(tab);
   if(commit)renameBay(b,val);
  };
  input.addEventListener('click',e=>e.stopPropagation());
  input.addEventListener('keydown',e=>{
   e.stopPropagation();
   if(e.key==='Enter'){e.preventDefault();finish(true)}
   else if(e.key==='Escape'){e.preventDefault();finish(false);tab.focus()}
  });
  input.addEventListener('blur',()=>finish(true));
  tab.replaceWith(input);
  input.focus();
  input.select();
 }
 function add(saved){
  const n=(Number.isInteger(saved?.n)&&saved.n>=1&&saved.n<=12&&!bays.some(x=>x.n===saved.n))?saved.n:nextGroupNumber();
  const customName=typeof saved?.name==='string'?saved.name.trim().replace(/\s+/g,' ').slice(0,32):'';
  const frame=document.createElement('iframe'),row=document.createElement('article');
  frame.title='Studio '+(customName||('Nhóm '+n));frame.allow='bluetooth; fullscreen';frame.src='/editor/index.html?brainBay='+n+'&room='+lesson;
  row.innerHTML='<button>'+(customName||('Nhóm '+n))+'</button><button>Kết nối</button><button>Dừng</button><span></span><button>QR nhóm</button><button hidden>Tải bài</button><button hidden>Đã xử lý</button><small></small>';
  const b={n,customName,label:customName||('Nhóm '+n),frame,row,note:'',network:''};bays.push(b);
  const [tab,connect,halt,qr,download,clear]=row.querySelectorAll('button');
  b.tabBtn=tab;
  tab.title='Bấm để sửa tên nhóm';
  const chip=document.createElement('button');
  const chipLabel=document.createElement('span');chipLabel.className='chip-label';chipLabel.textContent=b.label;
  chip.append(chipLabel);
  b.chip=chip;b.chipLabel=chipLabel;$('#switcher').append(chip);
  function openGroup(){
   setPickerOpen(false);
   select(b);
   if(b.auth)sync(b);
   if(matchMedia('(max-width:1060px)').matches)expand(false);
   row.scrollIntoView({block:'nearest'});
  }
  chip.onclick=openGroup;
  tab.onclick=e=>{e.stopPropagation();editSidebarName(b)};
  row.addEventListener('click',e=>{if(!e.target.closest('button,details,a,select,input'))openGroup()});
  const show=document.createElement('button');show.textContent='Xem QR';show.hidden=true;
  const removeBtn=document.createElement('button');removeBtn.type='button';removeBtn.className='remove-group';removeBtn.textContent='✕ Xóa';removeBtn.title='Xóa Nhóm '+n;removeBtn.setAttribute('aria-label','Xóa Nhóm '+n);
  removeBtn.onclick=()=>removeBay(b);
  b.removeBtn=removeBtn;
  const grant=document.createElement('button');grant.hidden=true;grant.className='grant';
  row.append(grant);b.remote=teacherControls(b,grant);
  show.onclick=()=>{select(b);$('#groups').scrollTop=0};qr.after(show,removeBtn);
  if(!window.brainOverview?.isOpen())expand(true);
  $('#current').textContent=b.label;
  let auto=false,connecting=false,nextTry=0,attempt=0;
  b.disableAuto=()=>{auto=false};
  async function link(retry){
   const studio=frame.contentWindow.brainBay;
   if(!studio?.connect){b.note='Chờ Studio sẵn sàng';return}
   if(connecting)return;
   connecting=true;
   try{
    await studio.connect(retry);
    auto=true;
   }catch{
    b.note=auto?'Chưa tìm thấy Brain · Bật lại đúng Brain của nhóm':'Chưa ghép được Brain · Kiểm tra Bluetooth hoặc nhóm đang giữ Brain';
   }finally{
    nextTry=Date.now()+Math.min(15000,3000*2**Math.min(3,attempt++));
    connecting=false;
   }
  }
  connect.onclick=async()=>{
   const studio=frame.contentWindow.brainBay;
   if(auto||studio?.connected()){
    auto=false;stop(b);
    try{await studio?.disconnect();b.note='Đã tắt tự nối lại'}catch{b.note='Kiểm tra kết nối Brain'}
    return;
   }
   if(!navigator.bluetooth||!navigator.locks){msg.textContent='Mở localhost bằng Chrome hoặc Edge có Bluetooth.';return}
   await link(!!studio?.radio?.().assigned);
  };
  halt.onclick=()=>stop(b);
  qr.className='qr';
  qr.onclick=async()=>{
   qr.disabled=true;
   try{
    if(b.auth){
     if((b.id||b.paired)&&!confirm('Ngắt học viên và đóng bài dùng chung của nhóm này? Mã QR mới sẽ tạo bài mới. Các bản đã lưu trong Lịch sử trên laptop vẫn tải được.'))return;
     b.remote.revoke();
     await api({...b.auth,action:'close'}).catch(()=>{throw Error('Chưa thể thu hồi mã. Hãy kiểm tra kết nối.')});
     resetLive(b);b.auth=null;b.urls=[];b.network='';b.id=null;qr.textContent='QR nhóm'
    }else{
     let initialDraft;
     try{
      const studio=frame.contentWindow?.brainBay;
      if(studio?.canvas?.())initialDraft=studio.draft();
     }catch{}
     const {key,admin,urls,networks}=await api({action:'create',address,draft:initialDraft});b.networks=networks;
     b.auth={key,admin};b.urls=urls;qr.textContent='Thu hồi QR';sync(b)
    }
    select(b);if(b.auth)$('#groups').scrollTop=0;
   }catch(e){msg.textContent=e.message}finally{qr.disabled=false}
  };
  download.onclick=async()=>{
   try{
    const result=await api({...b.auth,action:'read',download:b.id});
    if(!result.content)throw Error('Bài không còn trong phiên');
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([result.content],{type:'application/octet-stream'}));
    a.download='Nhom-'+n+'.goblocks';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    msg.textContent='Đã tải bản lưu nhóm '+n+'. Bài đang đồng bộ vẫn được giữ nguyên.';
   }catch(e){msg.textContent=e.message}
  };
  clear.onclick=async()=>{try{await api({...b.auth,action:'clear',id:b.id});await sync(b)}catch(e){msg.textContent=e.message}};
  const panel=document.createElement('details');
  panel.open=bays.length<=2;
  b.panel=panel;
  panel.innerHTML='<summary>Tín hiệu thực tế · 1–4 và Eye</summary><ol></ol><div class="signal-guide">Chỉ hiện tín hiệu vừa đo được. Khi chương trình đã dừng, xoay nhẹ từng trục hoặc nhấn rồi nhả Bumper. Nếu Brain không gửi dữ liệu tương ứng, cổng sẽ chưa xác định.</div><details><summary>Phân biệt lỗi cổng và motor</summary>Dừng chương trình. Thử cùng motor lần lượt ở hai cổng, chỉnh cổng trong Studio cho khớp. Thử lại bằng motor tốt. Nếu cả hai chỉ lỗi ở cùng một cổng, hãy kiểm tra cổng đó. Nếu chỉ một motor lỗi ở cả hai cổng, kiểm tra motor và dây. Chưa nhận diện có thể do chưa cắm hoặc chưa có dữ liệu.</details>';
  const eye=document.createElement('div');
  eye.className='eye-monitor';
  eye.innerHTML='<b>Cổng Eye</b><output title="Phát hiện vật thể"></output><output title="Màu nhận diện"></output>';
  const [objectLight,colorLight]=eye.querySelectorAll('output');
  const colors={red:'Đỏ',green:'Xanh lá',blue:'Xanh dương'};
  function light(el,state,label){
   if(el.dataset.state===state&&el.textContent===label)return;
   el.dataset.state=state;
   el.textContent=label;
  }
  const help=document.createElement('details');
  help.innerHTML='<summary>Eye chưa nhận sau khi cắm dây?</summary>Dừng chương trình, tắt Brain, cắm chắc dây Eye vào cổng xanh ngọc rồi bật Brain. Trạm sẽ thử nối lại. Đưa vật màu đến trước mắt để kiểm tra.';
  panel.querySelector('ol').after(eye,help);
  b.historyId=saved?.historyId||token();
  b.log=groupHistory(b);
  if(saved){
   const local=localStorage.getItem(draftKey(n))||sessionStorage.getItem(storageKey+':'+n);
   if(local){
    b.loadingLocal=true;frame.inert=true;
    const wait=setInterval(async()=>{
     const studio=frame.contentWindow.brainBay;
     if(!studio?.canvas())return;
     clearInterval(wait);
     try{await studio.applyDraft(local)}
     catch{b.note='Không mở được bài Studio đã lưu'}
     finally{b.loadingLocal=false;frame.inert=!!b.watch||b.remote.enabled}
    },150);
   }
   if(saved.auth){
    b.auth=saved.auth;b.network='Đang nối lại phiên lớp…';
    b.resuming=true;
   }
  }
  row.append(panel);
  const lines=Array.from({length:4},()=>panel.querySelector('ol').appendChild(document.createElement('li')));
  frame.addEventListener('load',()=>{
   let timeout;
   const record=()=>{
    clearTimeout(timeout);
    timeout=setTimeout(()=>{
     if(ended||b.loadingLocal)return;
     try{
      const studio=frame.contentWindow.brainBay;
      if(studio?.canvas()){
       const current=studio.draft();
       localStorage.setItem(draftKey(n),current);
       if(b.auth&&!b.paired&&!b.resuming)api({...b.auth,action:'seed',draft:current}).catch(()=>{});
      }
     }catch{b.note='Không lưu được bài Studio trên máy'}
    },250);
   };
   for(const event of ['pointerup','keyup','change'])frame.contentDocument.addEventListener(event,record,true);
  });
  $('nav').append(row);$('section').append(frame);select(b);row.scrollIntoView({block:'nearest'});
  const compare=document.createElement('div');
  compare.className='port-compare';
  compare.innerHTML='<button type="button">Ghi mốc trước</button><button type="button" disabled>So sánh sau</button><output aria-live="polite"></output>';
  panel.querySelector('.signal-guide').after(compare);
  const [before,after]=compare.querySelectorAll('button'),report=compare.querySelector('output');
  const alert=document.createElement('em');chip.append(alert);
  let baseline,reading=false;
  const power=document.createElement('div');
  power.className='bay-power';
  power.innerHTML='<button disabled type="button">Tắt Brain</button><output role="status"></output>';
  panel.before(power);
  const off=power.querySelector('button'),status=power.querySelector('output');
  let test=null;
  b.teacherBlock=()=>{
   if(!row.classList.contains('active')||!b.paired||ending||ended||document.hidden)return 'Chờ phiên nhóm';
   const hw=frame.contentWindow.brainBay;
   if(test||connecting||!hw?.connected())return 'Chờ Brain';
   if(hw.running())return 'Đang chạy';
   if(!b.online||!b.session?.synced)return 'Chờ đồng bộ';
   return b.remote.blocked()?'Chờ dừng':'';
  };
  b.runFromTeacher=async()=>{
   if(b.teacherBlock())return;
   $('#teacher-run').disabled=true;
   try{await b.remote.runTeacher();b.teacherNote=''}
   catch(e){b.teacherNote=e.message}
   if(row.classList.contains('active'))$('#teacher-status').textContent=b.teacherNote||'Đã gửi lệnh';
  };
  function blocked(studio){
   return ending||ended||reading||connecting||!studio?.power||!studio.connected()||studio.running()||b.remote.enabled||!!test;
  }
  function requestPower(){
   const studio=frame.contentWindow.brainBay;
   if(blocked(studio))return;
   if(!confirm('Tắt Brain '+b.label+'? Học viên cần bật lại bằng tay.')||blocked(studio))return;
   b.remote.revoke();frame.inert=true;
   const attempt={start:Date.now()};
   test=attempt;auto=true;
   off.disabled=grant.disabled=connect.disabled=true;
   status.textContent='Đang gửi yêu cầu tắt Brain…';
   studio.power('off').catch(()=>{if(test===attempt)attempt.error=true});
  }
  off.onclick=requestPower;
  function trackPower(online){
   if(!test)return;
   const elapsed=Math.floor((Date.now()-test.start)/1000);
   if(!online)status.textContent='Bluetooth đã ngắt. Kiểm tra đèn Brain. Khi cần, bật nguồn bằng tay để trạm nối lại.';
   else if(elapsed>=10||test.error)status.textContent='Chưa xác nhận được lệnh tắt. Kiểm tra đèn Brain.';
   else return;
   test=null;frame.inert=!!b.watch||b.remote.enabled;
  }
  const measure=document.createElement('output');
  measure.className='eye-data';
  eye.after(measure);
  const stamp=ms=>new Date(ms).toLocaleTimeString('vi-VN',{hour12:false});
  async function capture(first){
   const bridge=frame.contentWindow.brainBay;
   if(reading||!bridge?.connected()||bridge.running()||b.remote.enabled)return;
   reading=true;before.disabled=after.disabled=true;
   try{
    const config=await Promise.race([bridge.readConfig().catch(()=>null),new Promise(r=>setTimeout(()=>r(null),3000))]);
    if(!bridge.connected()){report.textContent='Brain mất kết nối. Thử lại sau khi nối.';return}
    const ports=bridge.diagnostics(),time=Date.now();
    if(first){
     baseline={config,ports,time};
     report.textContent='Mốc '+stamp(time)+' · '+(config?'Đã đọc cấu hình.':'Không đọc được cấu hình, chỉ so tín hiệu.')+' Giữ nguyên bài, đổi dây rồi kiểm tra phản hồi.';
    }else if(baseline){
     report.textContent=ports.map((item,i)=>{
      const previous=baseline.ports[i];
      const changed=config&&baseline.config&&config[i]!==baseline.config[i];
      const response=item.last&&item.last.at>baseline.time;
      const result=response?item.last.kind+' phản hồi lúc '+stamp(item.last.at):'Chưa có phản hồi mới';
      const cfg=!config||!baseline.config?'Không đọc được cấu hình':changed?'Cấu hình đổi':'Cấu hình giữ nguyên';
      return 'Cổng '+(i+1)+' · '+result+' · '+cfg;
     }).join('\n');
    }
   }finally{reading=false}
  }
  before.onclick=()=>capture(true);
  after.onclick=()=>capture(false);
  b.refresh=()=>{
   const bridge=frame.contentWindow.brainBay;
   const online=bridge?.connected();
   if(b.connected&&!online){
    stop(b);nextTry=Date.now()+12000;
    b.note=auto?'Mất Bluetooth · Nếu đèn Brain tắt, hãy bật lại bằng nút nguồn. Trạm sẽ thử nối lại.':'Đã ngắt Brain';
   }
   if(online&&!b.connected){
    status.textContent="";
    attempt=0;
    b.note=auto?'Đã nhận Brain · Kiểm tra thiết bị trước khi chạy':'';
   }
   const radio=bridge?.radio?.();
   if(auto&&!ending&&!ended&&!online&&!connecting&&radio?.assigned&&radio.idle&&Date.now()>=nextTry)link(true);
   b.connected=online;
   trackPower(online);
   chip.classList.toggle('online',!!online);
   chip.classList.toggle('joined',!!b.online);
   chip.title=b.online?'Mở bài học viên '+b.label:'Mở Studio '+b.label;
   b.remote.refresh();
   if(row.classList.contains('active')&&b.watch){
    const reason=b.teacherBlock();
    $('#teacher-run').disabled=!!reason;
    $('#teacher-status').textContent=reason||b.teacherNote||'Sẵn sàng';
   }
   show.hidden=!b.auth||b.paired;
   row.classList.toggle('student-ready',!!b.online);
   qr.textContent=b.paired?'Ngắt học viên':b.auth?'Thu hồi QR':'QR nhóm';
   row.classList.toggle('online',!!online);
   row.classList.toggle('pending',!!b.id);
   connect.textContent=online?'Ngắt Brain':auto?'Hủy tự nối':connecting?'Đang nối…':'Kết nối';
   connect.disabled=!!test||connecting||!!b.remote.enabled;
   off.disabled=blocked(bridge);
   if(test){grant.disabled=true;frame.inert=true}
   connect.title=online||auto?'Ngắt kết nối và tắt tự nối lại':'Kết nối Bluetooth';
   if(row.classList.contains('active'))$('#current').textContent=b.label+(bridge?.running()?' · Đang chạy':'');
   $('#count').textContent=bays.filter(x=>x.connected).length+'/'+bays.length+' Brain';
   let signal;
   try{if(online)signal=bridge?.eye?.()}catch{}
   light(objectLight,signal?.object?'object':'off',!online?'Chưa kết nối':!signal?'Chưa xác định':signal.object?'Có vật thể':'Chưa thấy vật');
   light(colorLight,signal?.color||'off',colors[signal?.color]||'Chưa rõ màu');
   const measurement=Number.isFinite(signal?.proximity)?'Độ gần '+signal.proximity+' / 255'+(Number.isFinite(signal.brightness)?' · Độ sáng '+signal.brightness:''):'';
   if(measure.textContent!==measurement)measure.textContent=measurement;
   const diagnostics=bridge?.diagnostics?.()||[];
   before.disabled=!!test||reading||!online||!!bridge?.running()||b.remote.enabled;
   after.disabled=before.disabled||!baseline;
   const issues=[];
   if(!online&&auto)issues.push('Mất Brain');
   if(b.seen&&!b.online)issues.push('Mất học viên');
   let readings;
   try{readings=bridge?.ports?.()}catch{}
   lines.forEach((line,i)=>{
    const value=online?(readings?.[i]||'Chưa có dữ liệu'):'Chưa kết nối';
    const info=diagnostics[i],last=info?.last;
    if(online&&(value.startsWith('Cảnh báo')||(last&&!info.fresh)))issues.push('Kiểm tra C'+(i+1));
    const text=value+(last?'\nGần nhất · '+last.kind+' · '+stamp(last.at):'');
    if(line.textContent!==text){
     line.textContent=text;
     line.classList.toggle('signal',!!online&&!/^(Chờ|Chưa|Cảnh báo)/.test(value));
     line.classList.toggle('warning',value.startsWith('Cảnh báo'));
    }
   });
   const summary=issues.join(' · ');
   if(alert.textContent!==summary)alert.textContent=summary;
   row.querySelector('span').textContent=(bridge?(online?'Brain đã kết nối':auto?'Đang tự nối lại Brain':'Chưa kết nối Brain'):'Đang tải Studio')+(bridge?.running()?' · Trình thông dịch đang chạy':'')+(b.network?' · '+b.network:'');
   row.querySelector('small').textContent=b.note;
   download.hidden=clear.hidden=!b.id;
  };
  updateRemoveButtons();
  document.body.classList.toggle('many-groups',bays.length>=4);
  window.brainOverview?.sync();
 }
 $('#stop').onclick=()=>bays.forEach(stop);
 $('#finish').onclick=async()=>{
  if(ending||bays.some(b=>b.row.querySelector('.qr').disabled))return;
  if(!confirm('Kết thúc phiên lớp? Các nhóm sẽ ngắt kết nối, mã QR hết hiệu lực và bài hiện tại sẽ đóng. Lịch sử đã lưu trên trình duyệt vẫn tải được trong 30 ngày.'))return;
  ending=true;
  bays.forEach(stop);
  captureLocal();
  $('main').inert=true;$('#add').disabled=true;$('#finish').disabled=true;
  try{
   for(const b of bays){
    if(!b.auth)continue;
    try{await api({...b.auth,action:'close'})}
    catch(e){if(!e.message.startsWith('Phiên hết hạn'))throw e}
    b.session?.close();b.auth=null;
    saveClass();
   }
   ended=true;
   for(const b of bays){
    localStorage.removeItem(draftKey(b.n));
    sessionStorage.removeItem(storageKey+':'+b.n);
   }
   localStorage.removeItem(storageKey);
   location.reload();
  }catch{
   ending=false;$('main').inert=false;$('#finish').disabled=false;$('#add').disabled=bays.length>=12;
   alert('Chưa đóng hết các nhóm. Kiểm tra máy chủ rồi bấm Kết thúc phiên lại.');
  }
 };
 window.addEventListener('storage',e=>{
  if(e.key!==storageKey||ended)return;
  if(!e.newValue||JSON.parse(e.newValue).lesson!==lesson){
   ended=true;bays.forEach(stop);document.body.inert=true;
   $('#notice').textContent='Phiên đã đổi ở tab khác. Tải lại để tiếp tục.';
  }
 });
 $('#add').onclick=()=>add();
 const overviewBtn=$('#overview-btn');
 if(overviewBtn)overviewBtn.onclick=()=>window.brainOverview?.toggle();
 window.brainOverview?.init({
  container:$('main'),
  getBays:()=>bays,
  onSelect:b=>{
   select(b);
   if(b.auth)sync(b);
   if(narrow.matches)expand(false);
   b.chip.scrollIntoView({inline:'nearest',block:'nearest'});
   b.row.scrollIntoView({block:'nearest'});
  },
  onStop:b=>stop(b),
  onRename:(b,val)=>renameBay(b,val),
  onRemove:b=>removeBay(b),
  onAdd:()=>{if(bays.length<12)add()},
  toggleBtn:overviewBtn
 });
 window.addEventListener('message',e=>{
  const b=bays.find(x=>x.frame.contentWindow===e.source);
  if(e.origin===location.origin&&b&&e.data?.type==='brain-busy')b.note='Brain đã ghép nhóm khác';
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)bays.forEach(b=>b.remote.revoke())});
 window.addEventListener('pagehide',()=>{bays.forEach(stop);captureLocal()});
 setInterval(()=>{bays.forEach(b=>b.refresh());updateGroupPicker()},250);
 setInterval(()=>bays.forEach(b=>{
  if(b.row.classList.contains('active')||!b.lastPoll||Date.now()-b.lastPoll>=3000){
   b.lastPoll=Date.now();sync(b);
  }
 }),1000);
 let saved;
 try{
  saved=JSON.parse(localStorage.getItem(storageKey)||sessionStorage.getItem(storageKey));
  if(/^[a-f0-9]{24}$/.test(saved?.lesson))lesson=saved.lesson;
  sessionStorage.removeItem(storageKey);
 }catch{}
 if(Array.isArray(saved?.groups)&&saved.groups.length&&saved.groups.length<=12){
  for(const group of saved.groups)add(group);
  select(bays[saved.active]||bays[0]);
  expand(!saved.compact);
  for(const b of bays)if(b.auth)resume(b);
 }else add();
 restoring=false;saveClass();
 document.addEventListener('visibilitychange',()=>{if(document.hidden)captureLocal()});
 for(const b of bays)sessionStorage.removeItem(storageKey+':'+b.n);
}
