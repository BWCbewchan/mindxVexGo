const $=q=>document.querySelector(q);
if('serviceWorker' in navigator){navigator.serviceWorker.register('/sw.js').catch(()=>{})}
function safeGet(s,k){try{return s.getItem(k)}catch{return null}}
function safeSet(s,k,v){try{s.setItem(k,v)}catch{}}
function safeDel(s,k){try{s.removeItem(k)}catch{}}
async function api(data){
 const r=await fetch('/studio/relay',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout?.(8000)});
 if(r.status===410&&(await r.clone().json().catch(()=>null))?.closed)throw Error('Phiên hết hạn · Giáo viên đã đóng phiên');
 if(!r.ok)throw Error(({403:'Mã đã ghép hoặc không có quyền',409:'Giáo viên chưa xử lý bài trước',410:'Phiên hết hạn, hãy quét QR mới',503:'Hãy kết nối laptop với Wi-Fi hoặc LAN của lớp',412:'Bài hoặc quyền chạy đã thay đổi. Kiểm tra lại.',413:'Bài quá lớn',422:'Không đúng định dạng VEX GO'})[r.status]||'Trạm không khả dụng');
 return r.json()
}
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('');
let modernBlocks=true;
function paintBlocks(frame){
 const doc=frame?.contentDocument;
 if(!doc?.head||doc.URL==='about:blank')return;
 doc.documentElement.classList.toggle('go-modern',modernBlocks);
 if(modernBlocks&&!doc.getElementById('go-block-style')){
  const css=doc.createElement('link');
  css.id='go-block-style';css.rel='stylesheet';css.href='/brain-hub/blocks.css?v=7';
  css.onload=()=>{try{frame.contentWindow?.dispatchEvent(new Event('resize'))}catch{}window.brainOverview?.sync()};
  doc.head.append(css);
 }
}
function followBlocks(frame){
 frame.addEventListener('load',()=>paintBlocks(frame));
}
if(document.body.classList.contains('student')){
 window.addEventListener('hashchange',()=>location.reload());
 const key=location.hash.slice(1),client=safeGet(localStorage,'paired:'+key)||safeGet(sessionStorage,'paired:'+key)||token();
 safeSet(localStorage,'paired:'+key,client);safeSet(sessionStorage,'paired:'+key,client);
 const msg=$('span'),frame=$('iframe'),studentFull=$('#student-fullscreen');
 followBlocks(frame);
 function receiveStyle(value){
  if(typeof value==='boolean'){modernBlocks=value;paintBlocks(frame)}
 }
 const fsEl=()=>document.fullscreenElement||document.webkitFullscreenElement||null;
 const canNativeFs=()=>!!(document.fullscreenEnabled||document.webkitFullscreenEnabled||document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen);
 const isStudentFs=()=>!!fsEl()||document.body.classList.contains('student-pseudo-fs');
 const pseudoExitBtn=document.createElement('button');
 pseudoExitBtn.type='button';
 pseudoExitBtn.className='student-pseudo-fs-exit';
 pseudoExitBtn.textContent='⤢ Thoát toàn màn hình';
 pseudoExitBtn.hidden=true;
 document.body.append(pseudoExitBtn);
 function syncStudentFsUI(){
  const active=isStudentFs();
  document.body.classList.toggle('student-is-fs',active);
  pseudoExitBtn.hidden=true;
  if(studentFull){
   studentFull.hidden=active;
   studentFull.title='Toàn màn hình';
   studentFull.setAttribute('aria-label',studentFull.title);
   studentFull.innerHTML='⛶ <b>Toàn màn hình</b>';
  }
 }
 async function enterStudentFs(){
  const root=document.documentElement;
  try{
   if(root.requestFullscreen){await root.requestFullscreen();syncStudentFsUI();return true}
   if(root.webkitRequestFullscreen){root.webkitRequestFullscreen();syncStudentFsUI();return true}
  }catch{}
  document.body.classList.add('student-pseudo-fs');
  syncStudentFsUI();
  return true;
 }
 async function exitStudentFs(){
  document.body.classList.remove('student-pseudo-fs');
  try{
   if(document.fullscreenElement&&document.exitFullscreen)await document.exitFullscreen();
   else if(document.webkitFullscreenElement&&document.webkitExitFullscreen)document.webkitExitFullscreen();
  }catch{}
  syncStudentFsUI();
 }
 pseudoExitBtn.onclick=exitStudentFs;
 if(studentFull){
  studentFull.hidden=false;
  studentFull.onclick=async()=>{
   if(isStudentFs())await exitStudentFs();
   else await enterStudentFs();
  };
  document.addEventListener('fullscreenchange',syncStudentFsUI);
  document.addEventListener('webkitfullscreenchange',syncStudentFsUI);
  syncStudentFsUI();
 }
 let session,studentCtrl=null,studentP2P=null,disconnected=false,studentMap=null,studentSlide=null,studentScreen=null,studentMonitor=null,monFrameTimer=null,lastMonFrameAt=0,pendingMonFrame=null,lastSimRunId=null,lastSimStopId=null,lastSimMapId=null,lastSimBoardSig='';
 let studentSlideActive=false,studentScreenActive=false,studentVirtualWanted=false;
 let slideProgTimer=null,lastSlideProgAt=0,pendingSlideProg=null;
 function syncStudentOverlays(){
  if(!studentMap)return;
  const hideMap=studentSlideActive||studentScreenActive;
  if(hideMap)studentMap.stop?.();
  studentMap.setVisible(studentVirtualWanted&&!hideMap);
 }
 function sendSlideProgress(progress){
  if(disconnected||!progress)return;
  if(studentP2P?.isOpen?.()&&studentP2P.send({type:'slide_progress',progress}))return;
  const now=Date.now();
  const wait=350-(now-lastSlideProgAt);
  if(wait<=0){
   clearTimeout(slideProgTimer);slideProgTimer=null;pendingSlideProg=null;
   lastSlideProgAt=now;
   api({action:'slide_progress',key,client,progress}).catch(()=>{});
  }else{
   pendingSlideProg=progress;
   if(!slideProgTimer){
    slideProgTimer=setTimeout(()=>{
     slideProgTimer=null;
     if(disconnected||!pendingSlideProg)return;
     const latest=pendingSlideProg;pendingSlideProg=null;
     lastSlideProgAt=Date.now();
     api({action:'slide_progress',key,client,progress:latest}).catch(()=>{});
    },wait);
   }
  }
 }
 function onSlide(slide){
  if(disconnected)return;
  studentSlideActive=!!(slide&&slide.url);
  if(!studentSlideActive){clearTimeout(slideProgTimer);slideProgTimer=null;pendingSlideProg=null}
  if(!studentSlide&&window.brainSlide?.createStudentViewer)studentSlide=window.brainSlide.createStudentViewer({onProgress:sendSlideProgress});
  studentSlide?.setSlide(slide||null);
  syncStudentOverlays();
 }
 function onScreen(active){
  if(disconnected)return;
  studentScreenActive=!!active;
  if(!studentScreen&&active&&window.brainScreenCast?.createStudentReceiver){
   studentScreen=window.brainScreenCast.createStudentReceiver({
    auth:{key,client},
    onActiveChange:nextActive=>{
     studentScreenActive=!!nextActive;
     syncStudentOverlays();
     studentCtrl?.applyP2P?.({screenActive:studentScreenActive});
    }
   });
  }
  studentScreen?.setActive?.(!!active);
  syncStudentOverlays();
 }
 function sendMonitorFrame(frame){
  if(disconnected||!frame)return;
  if(studentP2P?.isOpen?.()&&studentP2P.send({type:'monitor_frame',frame}))return;
  const minGap=1000;
  const now=Date.now();
  const wait=minGap-(now-lastMonFrameAt);
  if(wait<=0){
   clearTimeout(monFrameTimer);monFrameTimer=null;pendingMonFrame=null;
   lastMonFrameAt=now;
   api({action:'monitor_frame',key,client,frame}).catch(()=>{});
  }else{
   pendingMonFrame=frame;
   if(!monFrameTimer){
    monFrameTimer=setTimeout(()=>{
     monFrameTimer=null;
     if(disconnected||!pendingMonFrame)return;
     const latest=pendingMonFrame;pendingMonFrame=null;
     lastMonFrameAt=Date.now();
     api({action:'monitor_frame',key,client,frame:latest}).catch(()=>{});
    },wait);
   }
  }
 }
 function onMonitor(wanted){
  if(disconnected)return;
  const next=!!wanted;
  if(!next){clearTimeout(monFrameTimer);monFrameTimer=null;pendingMonFrame=null}
  if(!studentMonitor&&next&&window.brainStudentMonitor?.createStudentSender){
   studentMonitor=window.brainStudentMonitor.createStudentSender({onFrame:sendMonitorFrame});
  }
  studentMonitor?.setWanted?.(next);
 }
 const room=safeGet(localStorage,'room:'+key)||safeGet(sessionStorage,'room:'+key)||token().slice(0,24);
 safeSet(localStorage,'room:'+key,room);safeSet(sessionStorage,'room:'+key,room);
 function ensureStudentMap(){
  if(!studentMap&&!disconnected&&window.brainVirtualMap?.create){
   studentMap=window.brainVirtualMap.create({
    role:'student',
    getDraft:()=>{
     try{return frame.contentWindow?.brainBay?.draft?.()||null}catch{return null}
    }
   });
  }
  return studentMap;
 }
 function onSim(sim){
  if(!sim||disconnected)return;
  const map=ensureStudentMap();
  if(!map)return;
  const isVirtual=sim.mode==='virtual';
  const boardSig=sim.customBoard?JSON.stringify(sim.customBoard):'';
  if(sim.mapId&&(sim.mapId!==lastSimMapId||(boardSig&&boardSig!==lastSimBoardSig))){
   lastSimMapId=sim.mapId;
   lastSimBoardSig=boardSig;
   map.setMap(sim.mapId,sim.customBoard);
  }
  studentVirtualWanted=isVirtual;
  map.setVisible(isVirtual&&!studentSlideActive&&!studentScreenActive);
  if(isVirtual){
   const ensureDev=()=>{
    if(disconnected)return;
    try{frame.contentWindow?.brainBay?.ensureVirtualDevices?.()}catch{}
   };
   ensureDev();
   setTimeout(ensureDev,900);
  }
  const runId=Number(sim.runId)||0;
  const stopId=Number(sim.stopId)||0;
  if(lastSimRunId===null){
   lastSimRunId=runId;
   lastSimStopId=stopId;
   return;
  }
  if(runId>lastSimRunId){
   lastSimRunId=runId;
   if(isVirtual)map.run();
  }
  if(stopId>lastSimStopId){
   lastSimStopId=stopId;
   if(isVirtual)map.stop();
  }
 }
 const lockShield=document.createElement('div');
 lockShield.className='student-lock-shield';
 lockShield.hidden=true;
 lockShield.setAttribute('role','status');
 lockShield.innerHTML='<span class="student-lock-pill">🔒 Giáo viên đang khóa màn hình · Chỉ xem</span>';
 document.body.append(lockShield);
 const fsPrompt=document.createElement('div');
 fsPrompt.className='student-fs-prompt';
 fsPrompt.hidden=true;
 fsPrompt.innerHTML='<div class="student-fs-card"><strong>⛶ Mở toàn màn hình</strong><p>Giáo viên yêu cầu mở chế độ toàn màn hình để tập trung làm bài.</p><button type="button">Bấm để vào toàn màn hình</button></div>';
 let wantFullscreen=false;
 const enterFs=async()=>{
  await enterStudentFs();
  fsPrompt.hidden=true;
 };
 fsPrompt.onclick=enterFs;
 const onFsStateChange=()=>{
  if(isStudentFs())fsPrompt.hidden=true;
  else if(wantFullscreen&&!disconnected)fsPrompt.hidden=false;
 };
 document.addEventListener('fullscreenchange',onFsStateChange);
 document.addEventListener('webkitfullscreenchange',onFsStateChange);
 document.body.append(fsPrompt);
 function onFullscreen(enabled){
  if(disconnected)return;
  const next=!!enabled;
  const wasWanted=wantFullscreen;
  wantFullscreen=next;
  if(next){
   if(!isStudentFs())fsPrompt.hidden=false;
  }else{
   fsPrompt.hidden=true;
   if(wasWanted&&isStudentFs())exitStudentFs().catch(()=>{});
  }
 }
 function onLock(locked){
  if(disconnected)return;
  if(locked)studentMap?.stop?.();
  document.body.classList.toggle('is-locked',!!locked);
  frame.inert=!!locked;
  lockShield.hidden=!locked;
 }
 let recoveryChecked=false;
 function countBlocksInDraft(draftStr){
  if(typeof draftStr!=='string')return 0;
  return (draftStr.match(/<block\b/g)||[]).length;
 }
 function readLastWorkBackup(){
  try{
   const raw=safeGet(localStorage,'brain-last-work:v1');
   if(!raw)return null;
   const parsed=JSON.parse(raw);
   if(!parsed?.draft||typeof parsed.draft!=='string')return null;
   if(Date.now()-(Number(parsed.at)||0)>3*3600*1000)return null;
   const blocks=countBlocksInDraft(parsed.draft);
   if(blocks<2)return null;
   return {...parsed,blocks};
  }catch{return null}
 }
 function maybeOfferWorkRecovery(){
  if(recoveryChecked||disconnected)return;
  const backup=readLastWorkBackup();
  if(!backup||!backup.key||backup.key===key){recoveryChecked=true;return}
  let tries=0;
  const check=setInterval(()=>{
   if(disconnected||recoveryChecked||++tries>40){clearInterval(check);return}
   if(!session?.synced)return;
   const studio=frame.contentWindow?.brainBay;
   if(!studio?.canvas?.())return;
   clearInterval(check);
   recoveryChecked=true;
   let curBlocks=0;
   try{curBlocks=countBlocksInDraft(studio.draft())}catch{return}
   if(curBlocks>1||$('.student-recover-bar'))return;
   const bar=document.createElement('div');
   bar.className='student-recover-bar';
   bar.setAttribute('role','region');
   bar.setAttribute('aria-label','Khôi phục bài làm');
   const txt=document.createElement('span');
   txt.textContent='💾 Tìm thấy bài vừa làm ở phiên trước ('+backup.blocks+' khối lệnh). Bạn có muốn khôi phục không?';
   const restoreBtn=document.createElement('button');
   restoreBtn.type='button';
   restoreBtn.className='recover-yes';
   restoreBtn.textContent='Khôi phục bài';
   const dismissBtn=document.createElement('button');
   dismissBtn.type='button';
   dismissBtn.className='recover-no';
   dismissBtn.textContent='Bỏ qua';
   restoreBtn.onclick=async()=>{
    restoreBtn.disabled=true;
    try{
     await studio.applyDraft(backup.draft);
     safeSet(localStorage,'brain-last-work:v1',JSON.stringify({key,at:Date.now(),draft:backup.draft}));
     session?.checkpoint?.();
     bar.remove();
    }catch{
     restoreBtn.disabled=false;
    }
   };
   dismissBtn.onclick=()=>bar.remove();
   bar.append(txt,restoreBtn,dismissBtn);
   $('header')?.after(bar);
  },400);
 }
 function leaveStudio(reason){
  if(disconnected)return;
  let finalDraft=null;
  try{
   const liveDraft=frame.contentWindow?.brainBay?.draft?.();
   if(liveDraft&&countBlocksInDraft(liveDraft)>=2){
    finalDraft=liveDraft;
    safeSet(localStorage,'brain-last-work:v1',JSON.stringify({key,at:Date.now(),draft:liveDraft}));
   }
  }catch{}
  if(!finalDraft)finalDraft=readLastWorkBackup()?.draft||null;
  disconnected=true;
  $('.student-recover-bar')?.remove();
  clearTimeout(slideProgTimer);slideProgTimer=null;pendingSlideProg=null;
  clearTimeout(monFrameTimer);monFrameTimer=null;pendingMonFrame=null;
  lockShield.remove();fsPrompt.remove();wantFullscreen=false;
  document.body.classList.remove('is-locked');
  studentP2P?.close?.();studentP2P=null;
  studentMap?.destroy?.();
  studentMap=null;
  studentSlide?.destroy?.();
  studentSlide=null;
  studentScreen?.destroy?.();
  studentScreen=null;
  studentMonitor?.destroy?.();
  studentMonitor=null;
  studentCtrl?.close?.();
  studentCtrl=null;
  session?.close();
  frame.hidden=true;
  frame.src='about:blank';
  frame.remove();
  safeDel(localStorage,'paired:'+key);safeDel(sessionStorage,'paired:'+key);
  safeDel(localStorage,'room:'+key);safeDel(sessionStorage,'room:'+key);
  safeDel(localStorage,'brain-pending:'+key+':student');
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
    :'Giáo viên đã đóng phiên này. Nếu giáo viên tạo mã QR mới, khi quét vào nhóm bạn có thể khôi phục lại bài vừa làm.';
   card.append(icon,title,detail);
   if(finalDraft){
    const dl=document.createElement('button');
    dl.type='button';
    dl.className='student-ended-dl';
    dl.textContent='💾 Tải bài vừa làm (.goblocks)';
    dl.onclick=()=>{
     const a=document.createElement('a');
     a.href=URL.createObjectURL(new Blob([finalDraft],{type:'application/octet-stream'}));
     a.download='Bai-hoc-vien.goblocks';
     a.click();
     setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    };
    card.append(dl);
   }
   const home=document.createElement('a');
   home.href='/';
   home.textContent='Về trang chủ';
   card.append(home);
   screen.append(card);
   document.body.append(screen);
  }
 }
 let pairAttempts=0;
 async function pair(){
  try{
   receiveStyle((await api({action:'pair',key,client})).modernBlocks);
   if(disconnected)return;
   msg.textContent='Đã ghép · Đang mở Studio';
   frame.src='/editor/index.html?brainBay=student&room='+room;
   studentP2P=window.brainP2P?.createGuest({
    auth:{key,client},
    onMessage:m=>{
     if(disconnected)return;
     if(m.type==='state'){
      if(typeof m.modernBlocks==='boolean')receiveStyle(m.modernBlocks);
      if(m.sim)onSim(m.sim);
      if('locked' in m)onLock(!!m.locked);
      if('fullscreen' in m)onFullscreen(!!m.fullscreen);
      if('slide' in m)onSlide(m.slide||null);
      if('screenActive' in m)onScreen(!!m.screenActive);
      if('monitorWanted' in m)onMonitor(!!m.monitorWanted);
      studentCtrl?.applyP2P?.({
       ...(m.sim?{sim:m.sim}:{}),
       ...('locked' in m?{locked:!!m.locked}:{}),
       ...('runLocked' in m?{runLocked:!!m.runLocked}:{}),
       ...('slide' in m?{slide:m.slide||null}:{}),
       ...('screenActive' in m?{screenActive:!!m.screenActive}:{})
      });
     }else if(m.type==='block_style')receiveStyle(m.modernBlocks);
     else if(m.type==='access_changed')studentCtrl?.refresh();
     else if(m.type==='draft'){
      session?.receiveP2P?.(m);
      if(m.mode==='virtual')setTimeout(()=>{try{frame.contentWindow?.brainBay?.ensureVirtualDevices?.()}catch{}},350);
     }
     else if(m.type==='sim'&&m.sim){onSim(m.sim);studentCtrl?.applyP2P?.({sim:m.sim})}
     else if(m.type==='lock'){onLock(!!m.locked);studentCtrl?.applyP2P?.({locked:!!m.locked})}
     else if(m.type==='fullscreen')onFullscreen(!!m.fullscreen);
     else if(m.type==='slide'){onSlide(m.slide||null);studentCtrl?.applyP2P?.({slide:m.slide||null})}
     else if(m.type==='screen'){onScreen(!!m.active);studentCtrl?.applyP2P?.({screenActive:!!m.active})}
     else if(m.type==='monitor')onMonitor(!!m.enabled);
     else if(m.type==='disconnect')leaveStudio('Phiên hết hạn · Giáo viên đã đóng phiên');
    },
    onState:st=>{
     if(disconnected)return;
     session?.refresh();studentCtrl?.refresh?.();
     if(st.open)msg.textContent='Đã kết nối Studio · ⚡ '+(st.path||'LAN P2P');
    }
   });
   session=collaborate(frame,{key,client},msg,leaveStudio,studentP2P);
   maybeOfferWorkRecovery();
   studentCtrl=studentControls({key,client},session,leaveStudio,onSim,{
    run:()=>ensureStudentMap()?.run?.(),
    stop:()=>ensureStudentMap()?.stop?.()
   },onLock,studentP2P,onFullscreen,onSlide,onScreen,onMonitor,receiveStyle);
   const reportPresence=state=>{
    if(disconnected)return;
    const sentP2P=studentP2P?.isOpen?.()&&studentP2P.send({type:'presence',state});
    if(sentP2P&&state!=='offline')return;
    try{
     navigator.sendBeacon('/studio/relay',new Blob([JSON.stringify({action:'presence',key,client,state})],{type:'application/json'}));
    }catch{
     api({action:'presence',key,client,state}).catch(()=>{});
    }
   };
   const checkFocus=()=>reportPresence(document.hidden||!document.hasFocus()?'away':'active');
   document.addEventListener('visibilitychange',checkFocus);
   document.addEventListener('freeze',()=>reportPresence('away'));
   document.addEventListener('resume',checkFocus);
   window.addEventListener('pageshow',checkFocus);
   window.addEventListener('blur',()=>setTimeout(()=>{if(!document.hasFocus()&&document.activeElement!==frame)reportPresence('away')},120));
   window.addEventListener('focus',()=>reportPresence(document.hidden?'away':'active'));
   window.addEventListener('pagehide',()=>reportPresence('offline'));
   const hb=setInterval(()=>{
    if(disconnected){clearInterval(hb);return}
    if(studentP2P?.isOpen?.())studentP2P.send({type:'ping',state:document.hidden||!document.hasFocus()?'away':'active'});
   },2500);
   checkFocus();
  }catch(e){
   msg.textContent=e.message;
   if(/đã đóng phiên|không có quyền/.test(e.message)){
    leaveStudio(e.message);
   }else{
    pairAttempts++;
    msg.textContent=pairAttempts>3?'Đang chờ trạm giáo viên phản hồi · Hãy giữ mở màn hình này…':'Đang thử lại · Kiểm tra Wi-Fi của lớp';
    setTimeout(pair,Math.min(4000,1800+pairAttempts*350));
   }
  }
 }
 pair();
}else{
 const bays=[],msg=$('#notice');
 const getVirtualMaps=()=>window.brainVirtualMap?.MAPS?.length?window.brainVirtualMap.MAPS:[{id:'sandbox',name:'Sân tự do'}];
 function getActiveBay(){
  return bays.find(x=>x.row.classList.contains('active'))||bays[0]||null;
 }
 function getActiveBayDraft(){
  const b=getActiveBay();
  if(!b)return null;
  try{
   if(b.watch){
    const shared=b.room?.querySelector('iframe')?.contentWindow?.brainBay?.draft?.();
    if(shared)return shared;
   }
   return b.frame?.contentWindow?.brainBay?.draft?.()||null;
  }catch{return null}
 }
 const teacherMap=window.brainVirtualMap?.create({
  role:'teacher',
  getDraft:()=>getActiveBayDraft(),
  onStateChange:()=>{
   const cur=getActiveBay();
   if(cur)cur.refresh?.();
  }
 });
 let teacherSlide=null;
 const teacherScreenCast=window.brainScreenCast?.createTeacherBroadcaster?.({
  getBays:()=>bays,
  onStateChange:()=>window.brainOverview?.sync()
 })||null;
 const teacherModeToggle=$('#teacher-mode-toggle'),teacherMapSelect=$('#teacher-map-select');
 function mapLabelFor(id){
  return window.brainVirtualMap?.mapName?.(id)||id||'01 · Đường thẳng';
 }
 function openBayMapModal(b){
  window.brainVirtualMap?.openMapPicker?.({
   currentId:b.simMap||'straight',
   title:'Chọn sa bàn mô hình ảo · '+b.label,
   onPick:id=>setBaySimMode(b,'virtual',id)
  });
 }
 function refreshAllMapPickers(){
  for(const b of bays)b.syncModeControls?.();
  updateTeacherSimUI();
 }
 window.addEventListener('brain-virtual-maps-ready',refreshAllMapPickers);
 function isNewerMonitorFrame(prev,next){
  if(!next)return false;
  if(!prev)return true;
  return (next.seq||0)>(prev.seq||0)||(next.at||0)>(prev.at||0);
 }
 function applyMonitor(targets,enabled){
  const list=Array.isArray(targets)?targets:(targets?[targets]:[]);
  for(const b of list){
   if(!b||ending||ended||b.removing)continue;
   b.monitorWanted=!!enabled;
   if(!b.monitorWanted)b.monitorFrame=null;
   if(b.auth){
    const auth=b.auth;
    b.monSeq=(b.monSeq||0)+1;
    const seq=b.monSeq;
    b.monBusy=true;
    b.p2p?.send?.({type:'monitor',enabled:b.monitorWanted});
    api({...auth,action:'monitor',enabled:b.monitorWanted}).catch(()=>{})
     .finally(()=>{if(auth===b.auth&&b.monSeq===seq)b.monBusy=false});
   }
  }
  window.brainOverview?.sync();
 }
 function isNewerSlideProgress(prev,next){
  if(!next)return false;
  if(!prev)return true;
  if(Number.isFinite(next.seq)&&Number.isFinite(prev.seq)){
   if(next.seq!==prev.seq)return next.seq>prev.seq;
   return (!prev.thumb||!!prev._carriedThumb)&&!!next.thumb;
  }
  return (next.at||0)>(prev.at||0)||((!prev.thumb||!!prev._carriedThumb)&&!!next.thumb);
 }
 function applyBaySlideProgress(b,next){
  if(!isNewerSlideProgress(b.slideProgress,next))return false;
  const merged=(!next.thumb&&b.slideProgress?.thumb&&next.page===b.slideProgress.page)
   ?{...next,thumb:b.slideProgress.thumb,_carriedThumb:true}
   :next;
  b.slideProgress=merged;
  if(b.row.classList.contains('active')&&b.slide?.url&&!b.slide.follow){
   teacherSlide?.mirrorStudentProgress?.(b.slideProgress,b.label);
  }
  window.brainOverview?.sync();
  return true;
 }
 function flushBaySlideRelay(b){
  if(!b||ending||ended||b.removing||!b.auth)return;
  const auth=b.auth;
  const payload=b.slide?{...b.slide}:null;
  b.slideSeq=(b.slideSeq||0)+1;
  const seq=b.slideSeq;
  b.slideBusy=true;
  b.lastSlidePushAt=Date.now();
  api({...auth,action:'slide',slide:payload}).catch(()=>{})
   .finally(()=>{if(auth===b.auth&&b.slideSeq===seq)b.slideBusy=false});
 }
 function syncSlideControl(targets,patch){
  const list=Array.isArray(targets)?targets:(targets?[targets]:[]);
  let changed=false;
  for(const b of list){
   if(!b||ending||ended||b.removing||!b.slide?.url)continue;
   const next={...b.slide,...patch};
   if('follow' in patch)next.follow=!!patch.follow;
   if('page' in patch){
    const p=Math.floor(Number(patch.page));
    if(Number.isFinite(p)&&p>=1)next.page=p;
    else delete next.page;
   }
   b.slide=next;
   changed=true;
   if(b.auth){
    b.p2p?.send?.({type:'slide',slide:b.slide});
    const now=Date.now();
    const wait=300-(now-(b.lastSlidePushAt||0));
    if(wait<=0){
     clearTimeout(b.slidePushTimer);
     b.slidePushTimer=null;
     flushBaySlideRelay(b);
    }else if(!b.slidePushTimer){
     b.slidePushTimer=setTimeout(()=>{
      b.slidePushTimer=null;
      flushBaySlideRelay(b);
     },wait);
    }
   }
  }
  if(changed){
   updateTeacherSimUI();
   window.brainOverview?.sync();
  }
 }
 function updateTeacherSimUI(b){
  const active=b||getActiveBay();
  if(!active||!active.row.classList.contains('active'))return;
  const isVirtual=active.simMode==='virtual';
  const hasSlide=!!active.slide?.url;
  if(!teacherSlide&&hasSlide&&window.brainSlide?.createTeacherStage){
   teacherSlide=window.brainSlide.createTeacherStage({
    container:$('section'),
    onChangeSlide:()=>{
     const cur=getActiveBay();
     if(!cur)return;
     window.brainSlide?.openTeacherModal?.({
      targetLabel:cur.label||('Nhóm '+cur.n),
      currentSlide:cur.slide||null,
      onSend:slide=>applySlide([cur],slide),
      onClear:()=>applySlide([cur],null)
     });
    },
    onExitSlide:()=>{
     const cur=getActiveBay();
     if(!cur)return;
     applySlide([cur],null);
    },
    onToggleFollow:(nextFollow,page)=>{
     const cur=getActiveBay();
     if(!cur||!cur.slide?.url)return;
     const sameUrl=bays.filter(x=>x.slide?.url===cur.slide.url);
     const targets=sameUrl.length?sameUrl:[cur];
     const p=Math.max(1,Math.floor(Number(page)||Number(teacherSlide?.getProgress?.()?.page)||Number(cur.slide.page)||1));
     syncSlideControl(targets,{follow:!!nextFollow,page:p});
    },
    onTeacherPage:page=>{
     const cur=getActiveBay();
     if(!cur||!cur.slide?.url||!cur.slide.follow)return;
     const p=Math.max(1,Math.floor(Number(page)||1));
     const targets=bays.filter(x=>x.slide?.url===cur.slide.url&&x.slide.follow);
     if(!targets.length||targets.every(x=>(Number(x.slide?.page)||0)===p))return;
     syncSlideControl(targets,{page:p});
    }
   });
  }
  teacherSlide?.setSlide(hasSlide?active.slide:null);
  if(hasSlide&&!active.slide.follow){
   teacherSlide?.mirrorStudentProgress?.(active.slideProgress||null,active.label);
  }else{
   teacherSlide?.mirrorStudentProgress?.(null,'');
  }
  if(teacherMap){
   const curMap=active.simMap||'straight';
   teacherMap.setMap(curMap,window.brainVirtualMap?.getCustomBoard?.(curMap));
   teacherMap.setVisible(isVirtual&&!hasSlide);
  }
  if(teacherModeToggle){
   teacherModeToggle.textContent=isVirtual?'🗺 Mô hình ảo':'🤖 Thực tế';
   teacherModeToggle.setAttribute('aria-pressed',String(isVirtual));
   teacherModeToggle.classList.toggle('virtual',isVirtual);
  }
  if(teacherMapSelect){
   teacherMapSelect.hidden=!isVirtual;
   teacherMapSelect.textContent='🗺 '+mapLabelFor(active.simMap)+' ▾';
  }
 }
 async function applySlide(targets,slide){
  const list=Array.isArray(targets)?targets:(targets?[targets]:[]);
  for(const b of list){
   if(!b||ending||ended||b.removing)continue;
   clearTimeout(b.slidePushTimer);
   b.slidePushTimer=null;
   b.slide=slide?{...slide}:null;
   b.slideProgress=null;
   if(b.slide?.url){
    b.remote?.revoke?.();
    if(b.row.classList.contains('active'))teacherMap?.stop?.();
   }
   if(b.auth){
    b.p2p?.send?.({type:'slide',slide:b.slide});
    flushBaySlideRelay(b);
   }
  }
  updateTeacherSimUI();
  window.brainOverview?.sync();
 }
 async function setBaySimMode(b,nextMode,nextMap,customBoard){
  if(ending||ended||b.removing)return;
  if(b.slide?.url){
   clearTimeout(b.slidePushTimer);
   b.slidePushTimer=null;
   b.slide=null;
   b.slideProgress=null;
   if(b.auth){
    b.p2p?.send?.({type:'slide',slide:null});
    flushBaySlideRelay(b);
   }
  }
  const mode=nextMode==='virtual'?'virtual':'real';
  const mapId=nextMap||b.simMap||'straight';
  const prevMode=b.simMode||'real';
  const modeChanged=mode!==prevMode;
  let currentDraft;
  if(modeChanged){
   currentDraft=getBayLiveDraft(b);
   if(currentDraft){
    safeSet(localStorage,draftKey(b.n,prevMode),currentDraft);
   }
  }
  b.simMode=mode;
  b.simMap=mapId;
  b.syncModeControls?.();
  saveClass();
  if(mode==='real'&&prevMode==='virtual'&&b.row.classList.contains('active')){
   teacherMap?.stop?.();
  }
  if(modeChanged&&!b.paired){
   const targetDraft=safeGet(localStorage,draftKey(b.n,mode))||BLANK_GO_DRAFT;
   b.pendingLocalDraft=targetDraft;
   try{
    const localStudio=b.frame?.contentWindow?.brainBay;
    if(localStudio?.canvas?.()&&localStudio?.applyDraft){
     b.loadingLocal=true;
     await localStudio.applyDraft(targetDraft);
     if(mode==='virtual')localStudio.ensureVirtualDevices?.();
     b.pendingLocalDraft=null;
     b.loadingLocal=false;
     window.brainOverview?.sync();
    }
   }catch{b.loadingLocal=false}
  }
  if(b.auth){
   const auth=b.auth;
   b.modeSeq=(b.modeSeq||0)+1;
   const seq=b.modeSeq;
   b.modeBusy=true;
   const boardData=customBoard||window.brainVirtualMap?.getCustomBoard?.(mapId);
   b.p2p?.send?.({type:'sim',sim:{mode,mapId,runId:b.simRunId||0,stopId:b.simStopId||0,customBoard:boardData}});
   try{
    const res=await api({...auth,action:'mode',mode,mapId,customBoard:boardData,currentDraft:modeChanged?currentDraft:undefined});
    if(res?.sim){
     b.simRunId=Math.max(b.simRunId||0,res.sim.runId||0);
     b.simStopId=Math.max(b.simStopId||0,res.sim.stopId||0);
     b.p2p?.send({type:'sim',sim:res.sim});
    }
    if(modeChanged){
     if(res?.draft){
      safeSet(localStorage,draftKey(b.n,mode),res.draft);
      b.p2p?.send?.({type:'draft',draft:res.draft,revision:res.revision,force:true,mode});
      b.session?.receiveP2P?.({draft:res.draft,revision:res.revision,force:true,mode});
     }else{
      b.session?.refresh();
     }
    }
   }catch(e){
    if(auth===b.auth)b.note='Chưa đồng bộ chế độ · '+(e?.message||'Kiểm tra kết nối');
   }finally{
    if(auth===b.auth&&b.modeSeq===seq)b.modeBusy=false;
   }
  }
 }
 function stopAndLock(b){
  b.remote?.setLocked(true);
  stop(b);
 }
 function stop(b){
  b.remote?.revoke();
  if(b.simMode==='virtual'){
   if(b.row.classList.contains('active'))teacherMap?.stop?.();
   if(b.auth){
    b.simStopId=(b.simStopId||0)+1;
    const stopId=b.simStopId;
    b.p2p?.send?.({type:'sim',sim:{mode:'virtual',mapId:b.simMap||'straight',runId:b.simRunId||0,stopId}});
    api({...b.auth,action:'sim_stop',stopId}).then(r=>{
     if(r?.sim){b.simRunId=Math.max(b.simRunId||0,r.sim.runId||0);b.simStopId=Math.max(b.simStopId||0,r.sim.stopId||0);b.p2p?.send?.({type:'sim',sim:r.sim})}
    }).catch(()=>{});
   }
   try{if(b.frame.contentWindow?.brainBay?.running?.())b.frame.contentWindow?.brainBay.stop()}catch{}
   b.note='Đã yêu cầu dừng mô hình ảo';
   return;
  }
  try{b.frame.contentWindow?.brainBay.stop();b.note='Đã yêu cầu dừng · Kiểm tra robot'}catch{b.note='Không xác nhận được · Kiểm tra robot'}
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
 const BLANK_GO_DRAFT=JSON.stringify({platform:'GO',mode:'Blocks',appVersion:'4.0.1',minVersion:'4.0.0',fileFormat:'1.2.0',sdkVersion:'20230818.11.00.00',rconfig:[],slot:1,target:'Physical',workspace:'<xml xmlns="https://developers.google.com/blockly/xml"><block type="go_events_when_started" x="20" y="20"></block></xml>'});
 const draftKey=(n,mode)=>storageKey+':'+lesson+':'+n+(mode==='virtual'?':virtual':'');
 function saveClass(){
  if(restoring||ended)return;
  try{
   localStorage.setItem(storageKey,JSON.stringify({lesson,modernBlocks,
    active:bays.findIndex(b=>b.row.classList.contains('active')),
    compact:document.body.classList.contains('compact'),
    groups:bays.map(b=>({n:b.n,name:b.customName||'',auth:b.auth,runLocked:!!b.runLocked,locked:!!b.locked,studentFullscreen:!!b.studentFullscreen,slide:b.slide||null,monitorWanted:!!b.monitorWanted,pairedClient:b.auth?b.client:undefined,revision:b.session?.revision||b.lastRevision,historyId:b.historyId,simMode:b.simMode||'real',simMap:b.simMap||'sandbox'}))
   }));
  }catch{msg.textContent='Không lưu được phiên lớp. Hãy tải bài trước khi tải lại.'}
 }
 function captureLocal(){
  if(ended)return;
  for(const b of bays){
   try{
    const studio=b.frame.contentWindow?.brainBay;
    const shared=b.room?.querySelector('iframe')?.contentWindow?.brainBay;
    if(b.paired&&b.session?.ready&&shared?.canvas())localStorage.setItem(draftKey(b.n,b.simMode),shared.draft());
    else if(!b.paired&&!b.resuming&&!b.loadingLocal&&studio?.canvas())localStorage.setItem(draftKey(b.n,b.simMode),studio.draft());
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
 function getBayLiveDraft(b){
  if(!b)return undefined;
  try{
   if(b.paired||b.client||b.resuming){
    const shared=b.room?.querySelector('iframe')?.contentWindow?.brainBay;
    if(b.session?.ready&&shared?.canvas?.())return shared.draft();
    return undefined;
   }
   const local=b.frame?.contentWindow?.brainBay;
   if(!b.loadingLocal&&local?.canvas?.())return local.draft();
  }catch{}
  return b.pendingLocalDraft||safeGet(localStorage,draftKey(b.n,b.simMode))||undefined;
 }
 async function fetchLatestServerDraft(b){
  if(!b?.auth)return undefined;
  try{
   const after=Math.max(0,(Number(b.session?.revision||b.lastRevision)||1)-1);
   const h=await api({...b.auth,action:'history',after});
   return h?.batch?.at?.(-1)?.content||undefined;
  }catch{return undefined}
 }
 let bgRoomTimer=null;
 function scheduleBackgroundRooms(){
  if(bgRoomTimer||ending||ended)return;
  bgRoomTimer=setTimeout(()=>{
   bgRoomTimer=null;
   if(ending||ended)return;
   const next=bays.find(x=>x.seen&&x.auth&&!x.room&&!x.removing);
   if(!next)return;
   if(!studioLoader.hidden){scheduleBackgroundRooms();return}
   ensureSharedRoom(next);
   if(bays.some(x=>x.seen&&x.auth&&!x.room&&!x.removing))scheduleBackgroundRooms();
  },700);
 }
 function ensureSharedRoom(b){
  if(!b||b.room||!b.seen||!b.auth||b.removing||ended)return;
  const isAct=b.row.classList.contains('active');
  const room=document.createElement('div');
  room.className='shared';
  room.hidden=!isAct;
  room.inert=!isAct;
  const status=document.createElement('div'),editor=document.createElement('iframe');
  editor.title='Cùng sửa bài nhóm '+b.n;
  editor.allow="bluetooth 'none'";
  editor.src='/editor/index.html?brainBay=coach'+b.n+'&room='+token().slice(0,24);
  followBlocks(editor);
  room.append(status,editor);
  live.querySelector('.paper').append(room);
  b.room=room;
  if(isAct)syncLoader(b);
  b.p2p=window.brainP2P?.createHost({
   auth:b.auth,
   onMessage:m=>{
    b.lastP2PBeat=Date.now();
    if(m.type==='draft'&&!b.locked)b.session?.receiveP2P?.(m);
    else if(m.type==='slide_progress'&&m.progress){
     applyBaySlideProgress(b,m.progress);
    }else if(m.type==='monitor_frame'&&m.frame){
     if(b.monitorWanted&&isNewerMonitorFrame(b.monitorFrame,m.frame)){
      b.monitorFrame=m.frame;
      window.brainOverview?.sync();
     }
    }else if(m.type==='ping'){
     const nextSt=m.state==='away'?'away':'active';
     if(b.studentState!==nextSt){
      b.studentState=nextSt;b.online=true;
      b.network=nextSt==='away'?'⚠ Mất học viên (rời tab / tắt màn)':('Học viên đã kết nối Studio'+(b.p2pPath?' · ⚡ '+b.p2pPath:''));
      b.refresh?.();updateGroupPicker();window.brainOverview?.sync();
     }
    }else if(m.type==='rehydrate_req'){
     if(typeof m.client==='string'&&m.client.length===48)b.client=m.client;
     rehydrateBay(b,b.client);
    }else if(m.type==='presence'){
     b.studentState=m.state==='away'?'away':m.state==='offline'?'offline':'active';
     b.online=b.studentState!=='offline';
     b.network=b.studentState==='away'
      ?'⚠ Mất học viên (rời tab / tắt màn)'
      :b.online
       ?('Học viên đã kết nối Studio'+(b.p2pPath?' · ⚡ '+b.p2pPath:''))
       :'⚠ Học viên mất kết nối';
     b.refresh?.();
     updateGroupPicker();
     window.brainOverview?.sync();
    }
   },
   onState:st=>{
    const wasOpen=!!b.p2pPath;
    b.p2pPath=st.open?(st.path||'LAN P2P'):'';
    if(!wasOpen&&st.open){
     const mapId=b.simMap||'straight';
     b.p2p?.send?.({
      type:'state',
      modernBlocks,
      sim:{mode:b.simMode||'real',mapId,runId:b.simRunId||0,stopId:b.simStopId||0,customBoard:window.brainVirtualMap?.getCustomBoard?.(mapId)},
      locked:!!b.locked,
      runLocked:!!b.runLocked,
      fullscreen:!!b.studentFullscreen,
      slide:b.slide||null,
      monitorWanted:!!b.monitorWanted,
      screenActive:!!teacherScreenCast?.isWatching?.(b)
     });
    }
    b.session?.refresh();
    if(wasOpen&&!st.open&&b.paired){
     sync(b);
    }
    window.brainOverview?.sync();
   }
  });
  b.session=collaborate(editor,b.auth,status,undefined,b.p2p);
 }
 function draw(b){
  if(!b.row.classList.contains('active'))return;
  // A paired group has one visible workspace. Its hardware frame stays mounted for BLE.
  b.watch=!!(b.paired||b.resuming);
  live.hidden=!b.watch;
  b.frame.inert=!!b.loadingLocal||!!b.watch||b.remote?.enabled;
  for(const x of bays)if(x.room){x.room.hidden=x!==b;x.room.inert=x!==b}
  if(live.hidden){b.ensureFrame();return}
  if(live.dataset.group!==String(b.n)){
   live.dataset.group=String(b.n);
   $('#teacher-run').disabled=true;
   $('#teacher-status').textContent=b.simMode==='virtual'?'Chế độ mô hình ảo · Sẵn sàng':'Đang kiểm tra Brain';
   $('#teacher-stop').onclick=()=>stopAndLock(b);
   $('#teacher-run').onclick=()=>b.runFromTeacher?.();
   if(teacherModeToggle)teacherModeToggle.onclick=()=>{
    if(b.simMode==='virtual')setBaySimMode(b,'real',b.simMap);
    else openBayMapModal(b);
   };
   if(teacherMapSelect)teacherMapSelect.onclick=()=>openBayMapModal(b);
  }
  updateTeacherSimUI(b);
  const info=live.querySelector('strong');
  info.textContent=b.label+' · '+(b.resuming?'Đang nối lại phiên lớp…':!b.seen?'Chờ học viên mở bài…':b.online?'Đang cùng sửa':'Học viên mất kết nối');
  info.parentElement.hidden=!!(b.seen&&b.online);
  if(!b.seen)return;
  ensureSharedRoom(b);
 }
 function resetLive(b){
  try{
   const sharedDraft=b.room?.querySelector('iframe')?.contentWindow?.brainBay?.draft?.();
   if(sharedDraft){
    safeSet(localStorage,draftKey(b.n,b.simMode),sharedDraft);
    b.pendingLocalDraft=sharedDraft;
    const localStudio=b.frame?.contentWindow?.brainBay;
    if(localStudio?.canvas?.()&&localStudio?.applyDraft){
     localStudio.applyDraft(sharedDraft).then(()=>{b.pendingLocalDraft=null}).catch(()=>{});
    }
   }
  }catch{}
  clearTimeout(b.slidePushTimer);b.slidePushTimer=null;
  b.p2p?.send({type:'disconnect'});
  b.p2p?.close();b.p2p=null;b.p2pPath='';
  b.remote?.revoke();
  b.client=undefined;b.lastRevision=0;b.runLocked=false;b.runLockFailed=false;
  b.log?.reset();
  b.session?.close();b.room?.remove();b.room=null;b.session=null;
  Object.assign(b,{paired:false,watch:false,online:false,seen:false,resuming:false,studentState:'offline',slideProgress:null,monitorFrame:null});
  draw(b);
  if(b.row.classList.contains('active'))updateTeacherSimUI(b);
 }
 const studioLoader=document.createElement('div');
 studioLoader.className='studio-loader';
 studioLoader.innerHTML='<div class="studio-loader-pill"><span class="studio-spin"></span><span>Đang tải không gian khối lệnh…</span></div>';
 $('section')?.append(studioLoader);
 const loadMessage=studioLoader.querySelector('.studio-loader-pill span:last-child');
 const retry=document.createElement('button');
 retry.textContent='Thử lại';retry.hidden=true;retry.style.pointerEvents='auto';
 loadMessage.after(retry);
 let loadingFrame,loadingSince,failed=false;
 function syncLoader(b){
  const frame=b?.room&&b.watch?b.room.querySelector('iframe'):b?.frame;
  if(frame!==loadingFrame){
   loadingFrame=frame;loadingSince=performance.now();failed=false;
  }
  const ready=frame?.contentWindow?.brainBay?.canvas?.();
  studioLoader.hidden=!frame||!!ready;
  if(ready&&b?.watch)b.ensureFrame();
  if(studioLoader.hidden)return;
  const slow=performance.now()-loadingSince>12000;
  loadMessage.textContent=failed?'Không tải được Studio':slow?'Studio đang tải lâu hơn dự kiến':'Đang tải không gian khối lệnh…';
  retry.hidden=!(slow||failed)||!!frame.contentWindow?.brainBay||(frame===b.frame&&b.connected)||!!b.remote?.enabled;
 }
 retry.onclick=()=>{
  const b=bays.find(x=>x.row.classList.contains('active'));
  const frame=loadingFrame;
  if(!b||!frame||frame.contentWindow?.brainBay||(frame===b.frame&&b.connected)||b.remote?.enabled)return;
  loadingFrame=null;
  frame.src=frame.src;
  syncLoader(b);
 };
 window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==loadingFrame?.contentWindow||studioLoader.hidden)return;
  if(e.data?.type==='vex-editor-error')failed=true;
  else if(e.data?.type!=='vex-editor-ready')return;
  syncLoader(bays.find(x=>x.row.classList.contains('active')));
 });
 function select(b){
  // Restored pairs show the shared editor first. BLE also starts on demand.
  if(b.resuming&&!b.frameLoaded){
   setTimeout(()=>{if(b.row.classList.contains('active'))b.ensureFrame()},4000);
  }else b.ensureFrame();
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
  syncLoader(b);
  updateTeacherSimUI(b);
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
 async function rehydrateBay(b,clientId){
  if(!b?.auth||b.rehydrating||b.removing||ended)return false;
  const now=Date.now();
  if(b.lastRehydrateAt&&now-b.lastRehydrateAt<2200)return false;
  b.rehydrating=true;
  b.lastRehydrateAt=now;
  const auth=b.auth;
  let draft=getBayLiveDraft(b);
  const mapId=b.simMap||'straight';
  const customBoard=window.brainVirtualMap?.getCustomBoard?.(mapId);
  if(!draft)draft=safeGet(localStorage,draftKey(b.n,b.simMode))||undefined;
  const ok=await api({...auth,action:'rehydrate',modernBlocks,runLocked:!!b.runLocked,client:clientId||b.client||undefined,draft,mode:b.simMode,mapId,customBoard,slide:b.slide||null,locked:!!b.locked,fullscreen:!!b.studentFullscreen,monitorWanted:!!b.monitorWanted,screenActive:!!teacherScreenCast?.isWatching?.(b),revision:b.session?.revision||b.lastRevision||1}).then(()=>true).catch(()=>false);
  b.rehydrating=false;
  if(ok&&auth===b.auth)b.goneStrikes=0;
  return ok;
 }
 async function sync(b){
  if(!b.auth||b.busy)return;b.busy=true;
  const auth=b.auth;
  try{
   const lockSeq=b.runLockSeq;
   const s=await api({...auth,action:'read'});
   if(auth===b.auth&&!b.runLockFailed&&!b.runLockBusy&&lockSeq===b.runLockSeq&&typeof s.runLocked==='boolean')b.runLocked=s.runLocked;
   if(auth!==b.auth)return;
   b.goneStrikes=0;
   if(s.pairedClient&&b.client!==s.pairedClient){b.client=s.pairedClient;saveClass()}
   if(s.revision)b.lastRevision=s.revision;
   if(b.resuming){
    b.resuming=false;
    if(s.paired&&s.revision)b.seen=true;
    if(s.slide&&!b.slide)b.slide=s.slide;
   }
   b.id=s.id;b.log.sync(s.revision);
   b.paired=s.paired;b.online=s.online;
   if(s.paired&&teacherScreenCast?.isActive?.())teacherScreenCast.syncPeers?.();
   b.studentState=s.studentState||(s.online?'active':'offline');
   if(typeof s.locked==='boolean'&&!b.lockBusy)b.locked=s.locked;
   if(typeof s.fullscreen==='boolean'&&!b.fsBusy)b.studentFullscreen=s.fullscreen;
   if(s.sim&&!b.modeBusy){
    b.simRunId=Math.max(b.simRunId||0,Number(s.sim.runId)||0);
    b.simStopId=Math.max(b.simStopId||0,Number(s.sim.stopId)||0);
    const srvMode=s.sim.mode==='virtual'?'virtual':'real';
    const srvMap=s.sim.mapId||'straight';
    if(b.simMode!==srvMode||b.simMap!==srvMap){
     b.simMode=srvMode;
     b.simMap=srvMap;
     b.syncModeControls?.();
     saveClass();
    }
   }
   if(!b.slideBusy&&b.slide?.url&&s.slideProgress){
    applyBaySlideProgress(b,s.slideProgress);
   }
   if(!b.monBusy&&b.monitorWanted&&s.monitorFrame&&isNewerMonitorFrame(b.monitorFrame,s.monitorFrame)){
    b.monitorFrame=s.monitorFrame;
    window.brainOverview?.sync();
   }
   if(s.paired&&b.row.classList.contains('active')&&$('#pair').childElementCount)$('#pair').replaceChildren();

   if(s.paired&&s.revision&&!b.seen){
    b.seen=true;
    if(b.row.classList.contains('active')&&matchMedia('(max-width:1060px)').matches)expand(false);
   }
   if(b.seen&&!b.room&&!b.row.classList.contains('active'))scheduleBackgroundRooms();
   b.network=(b.studentState==='away'?'⚠ Mất học viên (rời tab / tắt màn)':s.online?('Học viên đã kết nối Studio'+(b.p2pPath?' · ⚡ '+b.p2pPath:'')):s.paired?(b.seen?'⚠ Học viên mất kết nối':'Đã quét QR · Đợi Studio'):'Chờ quét QR')+(s.id?' · Có bản lưu cũ':'');
   draw(b);
  }catch(e){
   if(auth!==b.auth)return;
   if(e.message.startsWith('Phiên hết hạn')){
    if(e.message.includes('đã đóng phiên')){resetLive(b);b.auth=null;saveClass();if(b.row.classList.contains('active'))select(b);return}
    const ok=await rehydrateBay(b);
    if(ok||b.p2p?.isOpen?.())return;
    b.goneStrikes=(b.goneStrikes||0)+1;
    if(!e.message.includes('đã đóng phiên')&&b.goneStrikes<60){b.network='Đang nối lại phiên…';return}
    b.id=null;resetLive(b);b.auth=null;saveClass();b.urls=[];b.row.querySelector('.qr').textContent='QR nhóm';if(b.row.classList.contains('active'))select(b);
    return;
   }
   b.online=false;draw(b);b.network=e.message;
  }finally{b.busy=false}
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
  localStorage.removeItem(draftKey(b.n,'real'));
  localStorage.removeItem(draftKey(b.n,'virtual'));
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
  const frameUrl='/editor/index.html?brainBay='+n+'&room='+lesson;
  followBlocks(frame);
  frame.title='Studio '+(customName||('Nhóm '+n));frame.allow='bluetooth; fullscreen';
  row.innerHTML='<button>'+(customName||('Nhóm '+n))+'</button><button>Kết nối</button><button>Dừng</button><span></span><button>QR nhóm</button><button hidden>Tải bài</button><button hidden>Đã xử lý</button><small></small>';
  const b={n,customName,label:customName||('Nhóm '+n),frame,row,note:'',network:'',frameLoaded:false,pendingLocalDraft:null,locked:!!saved?.locked,studentFullscreen:!!saved?.studentFullscreen,slide:saved?.slide||null,monitorWanted:!!saved?.monitorWanted,ensureFrame(){if(b.frameLoaded||b.removing||ended)return;b.frameLoaded=true;frame.src=frameUrl},simMode:saved?.simMode==='virtual'?'virtual':'real',simMap:(typeof saved?.simMap==='string'&&saved.simMap)?saved.simMap:'sandbox'};bays.push(b);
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
  b.syncModeControls=()=>{
   const isVirtual=b.simMode==='virtual';
   row.classList.toggle('virtual-mode',isVirtual);
   if(row.classList.contains('active'))updateTeacherSimUI(b);
  };
  b.syncModeControls();
  show.onclick=()=>{select(b);$('#groups').scrollTop=0};qr.after(show,removeBtn);
  if(!window.brainOverview?.isOpen())expand(true);
  $('#current').textContent=b.label;
  let auto=false,connecting=false,nextTry=0,attempt=0;
  b.disableAuto=()=>{auto=false};
  async function link(retry){
   const studio=frame.contentWindow?.brainBay;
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
   b.ensureFrame?.();
   const studio=frame.contentWindow?.brainBay;
   if(auto||studio?.connected()){
    auto=false;stop(b);
    try{await studio?.disconnect();b.note='Đã tắt tự nối lại'}catch{b.note='Kiểm tra kết nối Brain'}
    return;
   }
   if(!navigator.bluetooth||!navigator.locks){msg.textContent='Mở localhost bằng Chrome hoặc Edge có Bluetooth.';return}
   await link(!!studio?.radio?.().assigned);
  };
  halt.onclick=()=>stopAndLock(b);
  qr.className='qr';
  b.ensureQr=async()=>{
   if(b.removing||ended)return false;
   if(b.auth&&b.urls?.length)return true;
   if(b.auth){
    const res=await api({...b.auth,action:'network',address});
    b.urls=res.urls;b.networks=res.networks;
    if(b.row.classList.contains('active'))select(b);
    return !!b.urls?.length;
   }
   let initialDraft;
   try{
    const studio=frame.contentWindow?.brainBay;
    if(studio?.canvas?.())initialDraft=studio.draft();
   }catch{}
   if(!initialDraft)initialDraft=b.pendingLocalDraft||safeGet(localStorage,draftKey(n,b.simMode))||undefined;
   const otherMode=b.simMode==='virtual'?'real':'virtual';
   const otherDraft=safeGet(localStorage,draftKey(n,otherMode))||undefined;
   const boardData=window.brainVirtualMap?.getCustomBoard?.(b.simMap);
   const {key,admin,urls,networks}=await api({action:'create',modernBlocks,address,draft:initialDraft,otherDraft,mode:b.simMode,mapId:b.simMap,customBoard:boardData,slide:b.slide||null,runLocked:!!b.runLocked,locked:!!b.locked,fullscreen:!!b.studentFullscreen,monitorWanted:!!b.monitorWanted});
   b.networks=networks;b.auth={key,admin};b.urls=urls;qr.textContent='Thu hồi QR';
   saveClass();
   sync(b);
   return !!b.urls?.length;
  };
  qr.onclick=async()=>{
   qr.disabled=true;
   try{
    if(b.auth){
     if((b.id||b.paired)&&!confirm('Ngắt học viên và đóng bài dùng chung của nhóm này? Mã QR mới sẽ tạo bài mới. Các bản đã lưu trong Lịch sử trên laptop vẫn tải được.'))return;
     b.remote.revoke();
     await api({...b.auth,action:'close'}).catch(()=>{throw Error('Chưa thể thu hồi mã. Hãy kiểm tra kết nối.')});
     resetLive(b);b.auth=null;b.urls=[];b.network='';b.id=null;qr.textContent='QR nhóm'
    }else{
     await b.ensureQr();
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
   const local=localStorage.getItem(draftKey(n,b.simMode))||(b.simMode==='real'?sessionStorage.getItem(storageKey+':'+n):null);
   if(local){
    b.pendingLocalDraft=local;
    b.loadingLocal=true;frame.inert=true;
    const wait=setInterval(async()=>{
     if(b.removing||ended){clearInterval(wait);return}
     if(!b.frameLoaded)return;
     const studio=frame.contentWindow?.brainBay;
     if(!studio?.canvas())return;
     clearInterval(wait);
     const toLoad=b.pendingLocalDraft||local;
     try{
      await studio.applyDraft(toLoad);
      if(b.simMode==='virtual')studio.ensureVirtualDevices?.();
      b.pendingLocalDraft=null;
     }
     catch{b.note='Không mở được bài Studio đã lưu'}
     finally{b.loadingLocal=false;frame.inert=!!b.watch||b.remote.enabled}
    },50);
   }
   if(saved.auth){
    b.auth=saved.auth;b.runLocked=!!saved.runLocked;b.client=saved.pairedClient;b.lastRevision=saved.revision;b.network='Đang nối lại phiên lớp…';
    b.resuming=true;
   }
  }
  row.append(panel);
  const lines=Array.from({length:4},()=>panel.querySelector('ol').appendChild(document.createElement('li')));
  frame.addEventListener('load',()=>{
   if(b.pendingLocalDraft&&!b.loadingLocal){
    const pendingTimer=setInterval(async()=>{
     if(b.removing||ended||!b.pendingLocalDraft){clearInterval(pendingTimer);return}
     const studio=frame.contentWindow?.brainBay;
     if(!studio?.canvas?.())return;
     clearInterval(pendingTimer);
     const toApply=b.pendingLocalDraft;
     b.loadingLocal=true;
     try{
      await studio.applyDraft(toApply);
      if(b.simMode==='virtual')studio.ensureVirtualDevices?.();
      if(b.pendingLocalDraft===toApply)b.pendingLocalDraft=null;
     }catch{}
     finally{b.loadingLocal=false;frame.inert=!!b.watch||b.remote.enabled}
    },60);
   }
   let timeout;
   const record=()=>{
    clearTimeout(timeout);
    timeout=setTimeout(()=>{
     if(ended||b.loadingLocal)return;
     try{
      const studio=frame.contentWindow?.brainBay;
      if(studio?.canvas()){
       const current=studio.draft();
       localStorage.setItem(draftKey(n,b.simMode),current);
       if(b.auth&&!b.paired&&!b.resuming)api({...b.auth,action:'seed',draft:current}).catch(()=>{});
      }
     }catch{b.note='Không lưu được bài Studio trên máy'}
    },250);
   };
   for(const event of ['pointerup','keyup','change'])frame.contentDocument.addEventListener(event,record,true);
  });
  $('nav').append(row);$('section').append(frame);if(!restoring){select(b);row.scrollIntoView({block:'nearest'})}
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
   if(b.simMode==='virtual'){
    return teacherMap?.isRunning?.()?'Đang chạy mô hình ảo':'';
   }
   const hw=frame.contentWindow?.brainBay;
   if(test||connecting||!hw?.connected())return 'Chờ Brain';
   if(hw.running())return 'Đang chạy';
   if(!b.online||!b.session?.synced)return 'Chờ đồng bộ';
   return b.remote.blocked()?'Chờ dừng':'';
  };
  b.runFromTeacher=async()=>{
   if(b.teacherBlock())return;
   if(b.simMode==='virtual'){
    const mapId=b.simMap||'straight';
    const boardData=window.brainVirtualMap?.getCustomBoard?.(mapId);
    teacherMap?.setMap(mapId,boardData);
    teacherMap?.setVisible(true);
    teacherMap?.run?.();
    if(b.auth){
     b.simRunId=(b.simRunId||0)+1;
     const runId=b.simRunId;
     b.p2p?.send?.({type:'sim',sim:{mode:'virtual',mapId,runId,stopId:b.simStopId||0,customBoard:boardData}});
     api({...b.auth,action:'sim_run',runId}).then(r=>{
      if(r?.sim){b.simRunId=Math.max(b.simRunId||0,r.sim.runId||0);b.simStopId=Math.max(b.simStopId||0,r.sim.stopId||0);b.p2p?.send?.({type:'sim',sim:r.sim})}
     }).catch(()=>{});
    }
    b.teacherNote='Đang chạy mô hình ảo';
    if(row.classList.contains('active'))$('#teacher-status').textContent=b.teacherNote;
    return;
   }
   $('#teacher-run').disabled=true;
   try{await b.remote.runTeacher();b.teacherNote=''}
   catch(e){b.teacherNote=e.message}
   if(row.classList.contains('active'))$('#teacher-status').textContent=b.teacherNote||'Đã gửi lệnh';
  };
  function blocked(studio){
   return ending||ended||reading||connecting||!studio?.power||!studio.connected()||studio.running()||b.remote.enabled||!!test;
  }
  function requestPower(){
   const studio=frame.contentWindow?.brainBay;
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
   const bridge=frame.contentWindow?.brainBay;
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
   const bridge=frame.contentWindow?.brainBay;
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
   b.busyHardware=!!test||ending||ended||reading||connecting||b.removing;
   b.remote.refresh();
   if(row.classList.contains('active')&&b.watch){
    const reason=b.teacherBlock();
    $('#teacher-run').disabled=!!reason;
    $('#teacher-status').textContent=b.simMode==='virtual'?(reason||'Chế độ mô hình ảo · Sẵn sàng'):(reason||b.teacherNote||'Sẵn sàng');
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
   if(b.p2pPath&&b.lastP2PBeat&&Date.now()-b.lastP2PBeat>6500&&b.studentState==='active'){
    b.studentState='away';
    b.network='⚠ Mất học viên (mất tín hiệu / tắt màn)';
    window.brainOverview?.sync();
   }
   if(b.studentState==='away')issues.push('Mất học viên');
   else if(b.seen&&!b.online)issues.push('Mất học viên');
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
 $('#stop').onclick=()=>bays.forEach(stopAndLock);
 $('#finish').onclick=async()=>{
  if(ending||bays.some(b=>b.row.querySelector('.qr').disabled))return;
  if(!confirm('Kết thúc phiên lớp? Các nhóm sẽ ngắt kết nối, mã QR hết hiệu lực và bài hiện tại sẽ đóng. Lịch sử đã lưu trên trình duyệt vẫn tải được trong 30 ngày.'))return;
  ending=true;
  teacherScreenCast?.stop?.();
  bays.forEach(stop);
  captureLocal();
  $('main').inert=true;$('#add').disabled=true;$('#finish').disabled=true;
  try{
   for(const b of bays){
    if(!b.auth)continue;
    try{await api({...b.auth,action:'close'})}
    catch(e){if(!e.message.startsWith('Phiên hết hạn'))throw e}
    b.p2p?.send({type:"disconnect"});b.session?.close();b.auth=null;
    saveClass();
   }
   ended=true;
   for(const b of bays){
    localStorage.removeItem(draftKey(b.n,'real'));
    localStorage.removeItem(draftKey(b.n,'virtual'));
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
  let parsed=null;try{parsed=e.newValue?JSON.parse(e.newValue):null}catch{}if(!parsed||parsed.lesson!==lesson){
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
  getBlockStyle:()=>modernBlocks,
  async setBlockStyle(value){
   modernBlocks=value;saveClass();
   const results=await Promise.allSettled(bays.map(async b=>{
    paintBlocks(b.frame);paintBlocks(b.room?.querySelector('iframe'));
    if(!b.auth)return;
    await api({...b.auth,action:'block_style',modernBlocks:value});
    b.p2p?.send({type:'block_style',modernBlocks:value});
   }));
   return results.filter(r=>r.status==='rejected').length;
  },
  onSelect:b=>{
   select(b);
   if(b.auth)sync(b);
   if(narrow.matches)expand(false);
   b.chip.scrollIntoView({inline:'nearest',block:'nearest'});
   b.row.scrollIntoView({block:'nearest'});
  },
  onStop:b=>stopAndLock(b),
  onRename:(b,val)=>renameBay(b,val),
  onRemove:b=>removeBay(b),
  onModeAll:(mode,mapId,customBoard)=>{
   for(const b of bays)setBaySimMode(b,mode,mapId,customBoard);
   updateTeacherSimUI();
  },
  onModeOne:(b,mode,mapId,customBoard)=>{
   setBaySimMode(b,mode,mapId,customBoard);
   updateTeacherSimUI();
  },
  onSlide:(targets,slide)=>applySlide(targets,slide),
  getScreenCastState:()=>teacherScreenCast?.getStats?.()||{active:false,watchingCount:0,totalTargets:0},
  onScreenCast:async targets=>{
   if(!teacherScreenCast)return;
   if(teacherScreenCast.isActive()){
    teacherScreenCast.stop();
   }else{
    try{await teacherScreenCast.start(Array.isArray(targets)&&targets.length?targets:null)}catch{}
   }
   window.brainOverview?.sync();
  },
  onMonitor:(targets,enabled)=>applyMonitor(targets,enabled),
  onPreviewMonitor:b=>window.brainStudentMonitor?.openTeacherPreview?.({
   label:b.label,
   getFrame:()=>b.monitorFrame,
   onStop:()=>applyMonitor([b],false)
  }),
  onSlideFollow:(targets,follow)=>{
   const list=Array.isArray(targets)?targets:(targets?[targets]:[]);
   const active=getActiveBay();
   const curPage=Math.max(1,Math.floor(Number(teacherSlide?.getProgress?.()?.page)||Number(active?.slide?.page)||Number(list.find(x=>x?.slide?.page)?.slide?.page)||1));
   syncSlideControl(list,follow?{follow:true,page:curPage}:{follow:false});
  },
  onSlidePage:(targets,page)=>{
   const p=Math.max(1,Math.floor(Number(page)||1));
   syncSlideControl(targets,{page:p});
  },
  onBulkQr:targets=>{
   window.brainQrWall?.open?.({
    getBays:()=>bays,
    targetBays:Array.isArray(targets)&&targets.length?targets:undefined,
    ensureQr:b=>b.ensureQr?.(),
    switchNetwork:async nextAddress=>{
     address=nextAddress;
     const list=bays.filter(x=>x.auth&&!x.paired&&!x.removing);
     await Promise.all(list.map(async x=>{
      const res=await api({...x.auth,action:'network',address});
      x.urls=res.urls;x.networks=res.networks;
     }));
     const act=getActiveBay();
     if(act&&act.auth&&!act.paired)select(act);
     window.brainQrWall?.sync?.();
    },
    onSelect:b=>{
     window.brainQrWall?.close?.();
     select(b);
     if(b.auth)sync(b);
     window.brainOverview?.close?.();
    }
   });
  },
  onFullscreen:async(targets,fullscreen)=>{
   for(const b of targets){
    if(ending||ended||b.removing)continue;
    b.studentFullscreen=!!fullscreen;
    if(b.auth){
     const auth=b.auth;
     b.fsBusy=true;
     b.p2p?.send({type:'fullscreen',fullscreen:b.studentFullscreen});
     api({...auth,action:'fullscreen',fullscreen:b.studentFullscreen}).catch(()=>{})
      .finally(()=>{if(auth===b.auth)b.fsBusy=false});
    }
   }
   saveClass();
   window.brainOverview?.sync();
  },
  onLock:async(targets,locked)=>{
   for(const b of targets){
    if(ending||ended||b.removing)continue;
    b.locked=!!locked;
    if(b.locked)b.remote?.revoke();
    if(b.auth){
     const auth=b.auth;
     b.lockBusy=true;
     b.p2p?.send({type:'lock',locked:b.locked});
     api({...auth,action:'lock',locked:b.locked}).catch(()=>{})
      .finally(()=>{if(auth===b.auth)b.lockBusy=false});
    }
   }
   saveClass();
   window.brainOverview?.sync();
  },
  onBroadcast:async(source,targets)=>{
   if(!targets.length)return;
   let draft=getBayLiveDraft(source);
   if(!draft)draft=await fetchLatestServerDraft(source);
   if(!draft){msg.textContent='Chưa đọc được bài từ '+source.label;return}
   if(!confirm('Phát bài hiện tại của '+source.label+' sang '+targets.length+' nhóm khác? Bài hiện tại của các nhóm nhận sẽ được thay thế (bản cũ vẫn lưu trong Lịch sử).'))return;
   for(const t of targets){
    if(ending||ended||t.removing)continue;
    safeSet(localStorage,draftKey(t.n,t.simMode),draft);
    if(t.auth){
     t.p2p?.send({type:'draft',draft,force:true,mode:t.simMode});
     await api({...t.auth,action:'broadcast',draft}).catch(()=>{});
     t.session?.refresh();
    }else{
     t.pendingLocalDraft=draft;
     try{
      const ls=t.frame?.contentWindow?.brainBay;
      if(ls?.canvas?.()&&ls?.applyDraft){await ls.applyDraft(draft);t.pendingLocalDraft=null}
     }catch{}
    }
   }
   msg.textContent='Đã phát bài của '+source.label+' sang '+targets.length+' nhóm.';
   window.brainOverview?.sync();
  },
  onRemoveMany:async targets=>{
   const list=targets.filter(b=>bays.includes(b)&&!b.removing);
   if(!list.length||list.length>=bays.length)return;
   if(!confirm('Xóa '+list.length+' nhóm đã chọn? Kết nối Brain và mã QR của các nhóm này sẽ bị ngắt.'))return;
   for(const b of list){
    if(bays.length<=1)break;
    b.removing=true;
    b.disableAuto?.();
    stop(b);
    try{await b.frame.contentWindow?.brainBay?.disconnect()}catch{}
    if(b.auth){await api({...b.auth,action:'close'}).catch(()=>{});b.auth=null}
    resetLive(b);
    const idx=bays.indexOf(b);
    const wasActive=b.row.classList.contains('active');
    b.log?.destroy?.();b.chip.remove();b.row.remove();b.frame.remove();
    localStorage.removeItem(draftKey(b.n,'real'));
    localStorage.removeItem(draftKey(b.n,'virtual'));
    sessionStorage.removeItem(storageKey+':'+b.n);
    if(idx>=0)bays.splice(idx,1);
    if(wasActive&&bays.length)select(bays[Math.min(idx,bays.length-1)]);
   }
   document.body.classList.toggle('many-groups',bays.length>=4);
   $('#count').textContent=bays.filter(x=>x.connected).length+'/'+bays.length+' Brain';
   updateRemoveButtons();
   updateGroupPicker();
   saveClass();
   window.brainOverview?.sync();
  },
  onAction:(b,action)=>{
   if(action==='qr'){
    const hadAuth=!!b.auth;
    b.row.querySelector('.qr')?.click();
    if(!hadAuth){
     window.brainOverview?.close();
     expand(true);
     $('#groups').scrollTop=0;
    }
   }else if(action==='show-qr'){
    select(b);
    expand(true);
    $('#groups').scrollTop=0;
   }else if(action==='connect'){
    b.row.querySelector('button:nth-child(2)')?.click();
   }else if(action==='grant'){
    b.row.querySelector('.grant')?.click();
   }else if(action==='history'){
    b.historyButton?.click();
   }else if(action==='run'){
    if(b.slide?.url||teacherScreenCast?.isWatching?.(b))return;
    if(b.simMode==='virtual'){
     const mapId=b.simMap||'straight';
     const boardData=window.brainVirtualMap?.getCustomBoard?.(mapId);
     if(!b.paired&&!b.row.classList.contains('active'))select(b);
     if(b.row.classList.contains('active')){
      teacherMap?.setMap(mapId,boardData);
      teacherMap?.setVisible(true);
      teacherMap?.run?.();
     }
     if(b.auth){
      b.simRunId=(b.simRunId||0)+1;
      const runId=b.simRunId;
      b.p2p?.send?.({type:'sim',sim:{mode:'virtual',mapId,runId,stopId:b.simStopId||0,customBoard:boardData}});
      api({...b.auth,action:'sim_run',runId}).then(r=>{if(r?.sim){b.simRunId=Math.max(b.simRunId||0,r.sim.runId||0);b.simStopId=Math.max(b.simStopId||0,r.sim.stopId||0);b.p2p?.send?.({type:'sim',sim:r.sim})}}).catch(()=>{});
     }
    }else if(b.paired){
     select(b);
     b.runFromTeacher?.();
    }else{
     try{b.frame.contentWindow?.brainBay?.run?.()}catch{}
    }
   }else if(action==='download'){
    (async()=>{
     try{
      let content=getBayLiveDraft(b);
      if(!content)content=await fetchLatestServerDraft(b);
      if(!content)throw Error('Studio chưa sẵn sàng');
      const safe=(b.label||('Nhom-'+b.n)).replace(/[^a-zA-Z0-9À-ɏḀ-ỿ_-]+/g,'-');
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([content],{type:'application/octet-stream'}));
      a.download=safe+'.goblocks';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
     }catch(e){msg.textContent=e?.message||'Không tải được bài của nhóm'}
    })();
   }
  },
  onAdd:()=>{if(bays.length<12)add()},
  toggleBtn:overviewBtn
 });
 window.addEventListener('message',e=>{
  const b=bays.find(x=>x.frame.contentWindow===e.source);
  if(e.origin===location.origin&&b&&e.data?.type==='brain-busy')b.note='Brain đã ghép nhóm khác';
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)bays.forEach(b=>b.remote.revoke())});
 window.addEventListener('pagehide',()=>{teacherScreenCast?.stop?.();bays.forEach(stop);captureLocal()});
 setInterval(()=>{bays.forEach(b=>b.refresh());updateGroupPicker();const act=bays.find(x=>x.row.classList.contains('active'));if(act&&!studioLoader.hidden)syncLoader(act)},500);
 setInterval(()=>{
  const now=Date.now();
  const overviewOpen=!!window.brainOverview?.isOpen?.();
  bays.forEach(b=>{
   if(!b.auth)return;
   const isActive=b.row.classList.contains('active');
   const p2pOpen=!!b.p2p?.isOpen?.();
   const noP2P=!p2pOpen;
   const slideWatch=!!b.slide?.url&&(isActive||overviewOpen)&&noP2P;
   const monWatch=!!b.monitorWanted&&(isActive||overviewOpen)&&noP2P;
   const interval=p2pOpen&&!b.remote?.enabled
    ?(isActive?12000:20000)
    :(slideWatch?550:(monWatch?700:(isActive?1000:4000)));
   if(!b.lastPoll||now-b.lastPoll>=interval){
    b.lastPoll=now;sync(b);
   }
  });
 },500);
 let saved;
 try{
  saved=JSON.parse(localStorage.getItem(storageKey)||sessionStorage.getItem(storageKey));
  if(/^[a-f0-9]{24}$/.test(saved?.lesson))lesson=saved.lesson;
  sessionStorage.removeItem(storageKey);
 }catch{}
 if(Array.isArray(saved?.groups)&&saved.groups.length&&saved.groups.length<=12){
  modernBlocks=saved.modernBlocks!==false;
  for(const group of saved.groups)add(group);
  select(bays[saved.active]||bays[0]);
  expand(!saved.compact);
  for(const b of bays)if(b.auth)resume(b);
 }else{add();select(bays[0])}
 restoring=false;saveClass();
 // Keep unopened groups lightweight. Only warm the next group after the active
 // editor is usable and the browser has spare resources.
 if(!navigator.connection?.saveData&&(!navigator.deviceMemory||navigator.deviceMemory>=8)){
  const warm=setInterval(()=>{
   if(ended||bays.length<2){clearInterval(warm);return}
   if(document.hidden||!studioLoader.hidden)return;
   clearInterval(warm);
   window.requestIdleCallback?.(()=>{
    if(document.hidden||ended||!studioLoader.hidden)return;
    const i=bays.findIndex(x=>x.row.classList.contains('active'));
    const next=bays[(i+1)%bays.length];
    if(i>=0&&!next?.frameLoaded)next?.ensureFrame();
   });
  },2500);
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)captureLocal()});
 for(const b of bays)sessionStorage.removeItem(storageKey+':'+b.n);
}
