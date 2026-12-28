function studentControls(auth,session,onDisconnect,onSim,virtualCtrl,onLock,p2p,onFullscreen,onSlide,onScreen,onMonitor,receiveStyle){
 const run=$('#run'),halt=$('#halt'),label=$('.remote output');
 let state={},epoch=0,pending=false,goneCount=0,closed=false,pollTimer=null,lastRehydrateReq=0;
 const phases={ready:'Sẵn sàng · Qua laptop',queued:'Laptop đang nhận bài',starting:'Đang khởi động',running:'Laptop đang chạy bài',stopping:'Đã yêu cầu dừng',blocked:'Kiểm tra bài'};
 function render(){
  if(state.screenActive){
   run.hidden=true;
   halt.hidden=true;
   halt.disabled=true;
   run.disabled=true;
   label.textContent='🔴 Đang xem màn hình giáo viên';
   return;
  }
  if(state.slide?.url){
   run.hidden=true;
   halt.hidden=true;
   halt.disabled=true;
   run.disabled=true;
   label.textContent='📑 Chế độ xem Slide';
   return;
  }
  if(state.locked){
   run.hidden=true;
   halt.hidden=true;
   halt.disabled=true;
   run.disabled=true;
   label.textContent='🔒 Chỉ xem · Giáo viên đang khóa';
   return;
  }
  if(state.sim?.mode==='virtual'){
   run.hidden=false;
   halt.hidden=false;
   halt.disabled=false;
   run.disabled=false;
   label.textContent='Chế độ mô hình ảo · Xem bản đồ';
   return;
  }
  const showControls=!!state.allowed;
  run.hidden=!showControls;
  halt.hidden=!showControls;
  halt.disabled=!showControls;
  run.disabled=pending||!showControls||state.phase!=='ready'||!session.synced;
  label.textContent=showControls?(state.phase==='ready'&&!session.synced?'Chờ đồng bộ':phases[state.phase]):(state.runLocked?'Giáo viên đã khóa chạy':'Chờ Brain và bài đồng bộ');
 }
 async function request(action){
  if(action==='start'&&(pending||!state.allowed||state.phase!=='ready'||!session.synced)){render();return}
  const id=++epoch;
  pending=true;run.disabled=true;
  if(action==='start')label.textContent='Đang gửi tới laptop';
  try{
   const next=await api({...auth,action,nonce:state.nonce,revision:session.revision});
   if(id!==epoch)return;
   state=next;pending=false;
   if(next.sim)onSim?.(next.sim);
   if('slide' in next)onSlide?.(next.slide||null);
   if('screenActive' in next)onScreen?.(!!next.screenActive);
   if('monitorWanted' in next)onMonitor?.(!!next.monitorWanted);
   onLock?.(!!next.locked);
   onFullscreen?.(!!next.fullscreen);
   render();
   refreshAccess();
  }catch{
   if(id!==epoch)return;
   pending=false;run.disabled=true;
   label.textContent=action==='halt'?'Báo giáo viên dừng ngay':'Kiểm tra kết nối';
  }
 }
 run.onclick=()=>{
  if(state.sim?.mode==='virtual'){virtualCtrl?.run?.();return}
  request('start');
 };
 halt.onclick=()=>{
  if(state.sim?.mode==='virtual'){virtualCtrl?.stop?.();return}
  request('halt');
 };
 let polling=false,refreshRequested=false;
 function refreshAccess(){
  if(closed)return;
  clearTimeout(pollTimer);
  if(polling){refreshRequested=true;return}
  pollTimer=setTimeout(poll,0);
 }
 async function poll(){
  if(closed||polling)return;
  polling=true;
  let nextDelay=null;
  try{
  if(!pending){
   const id=epoch;
   try{
    const next=await api({...auth,action:'access'});
    if(closed)return;
    if(id===epoch){
     receiveStyle?.(next.modernBlocks);
     state=next;
     goneCount=0;
     if(next.sim)onSim?.(next.sim);
     if('slide' in next)onSlide?.(next.slide||null);
     if('screenActive' in next)onScreen?.(!!next.screenActive);
     if('monitorWanted' in next)onMonitor?.(!!next.monitorWanted);
     onLock?.(!!next.locked);
     onFullscreen?.(!!next.fullscreen);
     render();
    }
   }
   catch(e){
    if(closed)return;
    if(id===epoch){
     if(/hết hạn|không có quyền/.test(e?.message||'')){
      const explicitlyClosed=e.message.includes('đã đóng phiên')||e.message.includes('không có quyền');
      if(explicitlyClosed){
       closed=true;
       state.phase='offline';run.disabled=true;halt.disabled=true;
       onDisconnect?.(e.message);
       return;
      }
      if(Date.now()-lastRehydrateReq>6000){
       lastRehydrateReq=Date.now();
       if(p2p?.isOpen?.())p2p.send({type:'rehydrate_req',client:auth.client});
      }
      if(p2p?.isOpen?.()){
       goneCount=0;
       nextDelay=4500;
      }else{
       goneCount=Math.min(goneCount+1,12);
       state={...state,allowed:false,phase:'offline'};
       if(state.sim?.mode!=='virtual'){run.disabled=true;halt.disabled=true}
       label.textContent='⚡ Đang tự nối lại với trạm giáo viên…';
       nextDelay=Math.min(5000,1000*goneCount);
      }
     }else{
      goneCount=0;
      if(!p2p?.isOpen?.()){
       state={...state,allowed:false,phase:'offline'};
       if(state.sim?.mode!=='virtual'){run.disabled=true;halt.disabled=true}
       label.textContent='⚡ Mất liên lạc tạm thời · Đang tự nối lại';
      }
     }
    }
   }
  }
  }finally{polling=false}
  if(!closed&&document.body.isConnected){
   const p2pIdle=p2p?.isOpen?.()&&!state.allowed;
   const interval=refreshRequested?0:nextDelay??(state.allowed?550:(p2pIdle?4500:(state.sim?.mode==='virtual'?1800:2000)));
   refreshRequested=false;
   clearTimeout(pollTimer);
   pollTimer=setTimeout(poll,interval);
  }
 }
 poll();
 const onPageHide=()=>{
  if(!closed&&state.allowed)navigator.sendBeacon('/studio/relay',new Blob([JSON.stringify({...auth,action:'halt'})],{type:'application/json'}));
 };
 window.addEventListener('pagehide',onPageHide);
 return {
  refresh:refreshAccess,
  applyP2P(patch){
   if(closed||!patch||typeof patch!=='object')return;
   state={...state,...patch};
   render();
  },
  close(){
   closed=true;
   clearTimeout(pollTimer);
   pollTimer=null;
   window.removeEventListener('pagehide',onPageHide);
  }
 };
}
function teacherControls(b,button){
 const brain=()=>{try{return b.frame?.contentWindow?.brainBay}catch{return null}};
 const editor=()=>{try{return b.room?.querySelector('iframe')?.contentWindow?.brainBay}catch{return null}};
 const config=()=>{try{const d=editor()?.draft?.();return d?JSON.stringify(JSON.parse(d).rconfig):''}catch{return ''}};
 let retryAt=0,granting=false,access,sequence=0,lastBeat=0,phase='ready',started=0,until=0;
 function revoke(reason){
  sequence++;
  retryAt=Date.now()+1200;
  const previous=access;access=null;
  if(previous){
   try{brain()?.stop()}catch{}
   api({...previous,action:'revoke'}).then(()=>b.p2p?.send({type:'access_changed'})).catch(()=>{});
   b.note=reason||'Đã ngắt điều khiển · Kiểm tra robot';
  }
  b.frame.inert=!!b.watch;
 }
 function safe(a){
  try{return !b.runLocked&&!b.locked&&a===access&&b.auth?.key===a.key&&brain()?.connected()&&b.online&&
   !document.hidden&&editor()&&config()===a.config}catch{return false}
 }
 function refresh(){
  if(access&&(Date.now()-lastBeat>3000||!safe(access)))revoke('Mất tín hiệu hoặc đổi thiết bị · Kiểm tra robot');
  button.hidden=!b.paired||b.simMode==='virtual';
  button.disabled=!!b.runLockBusy;
  button.textContent=b.runLocked?'Mở khóa chạy':'Khóa chạy';
  button.title=b.runLocked?'Cho học viên tự bấm Chạy':'Dừng và khóa học viên chạy robot';
  if(!access&&!granting&&!button.hidden&&!b.busyHardware&&!b.runLockBusy&&!b.runLocked&&!b.locked&&b.connected&&b.online&&b.session?.synced&&Date.now()>=retryAt&&!document.hidden&&!brain()?.running())connectStudent();
  button.setAttribute('aria-pressed',String(!!b.runLocked));
 }
 async function poll(a){
  if(a!==access)return;
  try{
   if(!safe(a))return revoke();
   if(phase==='running'&&!brain().running()){
    if(Date.now()-started>900){phase='stopping';until=Date.now()+900;b.note='Studio kết thúc · Kiểm tra robot'}
   }
   if(phase==='stopping'&&Date.now()>until&&!brain().running())phase='ready';
   const {grant,key,admin}=a;
   const data=await api({grant,key,admin,action:'poll',phase});
   if(a!==access)return;
   if(!data.allowed||!safe(a)||Date.now()-lastBeat>3000)return revoke();
   lastBeat=Date.now();
   if(data.stop){
    brain().stop();phase='stopping';until=Date.now()+1000;
    b.note='Học viên yêu cầu dừng · Kiểm tra robot';
   }else if(data.command){
    const cmd=data.command;
    const valid=()=>safe(a)&&phase==='ready'&&!brain().running()&&b.session.synced&&b.session.revision===cmd.revision;
    if(!valid())return revoke('Bài chưa đồng bộ · Đang chờ đồng bộ');
    const stillReady=()=>safe(a)&&phase==='ready'&&Date.now()-lastBeat<1500&&b.session.synced&&b.session.revision===cmd.revision;
    await brain().runShared(editor(),stillReady,async()=>{
     const ok=await api({grant,key,admin,action:'claim',id:cmd.id});
     return ok.allowed&&stillReady();
    });
    started=Date.now();phase='running';b.note='Đã gửi lệnh chạy của học viên';
   }
  }catch(e){if(a===access)revoke('Không thể tiếp tục · '+e.message)}
  if(a===access)setTimeout(()=>poll(a),250);
 }
 async function setLocked(locked){
  const auth=b.auth;
  if(!auth||!b.paired||b.simMode==='virtual'||(b.runLockBusy&&!locked))return;
  if(b.runLockBusy){b.lockAfter=true;return}
  b.runLockBusy=true;
  b.runLockSeq=(b.runLockSeq||0)+1;
  if(locked){b.runLocked=true;revoke()}
  refresh();
  try{
   const result=await api({...auth,action:'run_lock',locked});
   if(auth!==b.auth)return;
   b.runLockFailed=false;b.runLocked=result.runLocked;
   b.p2p?.send({type:'access_changed'});
   b.note=locked?'Đã khóa chạy':'Học viên có thể tự chạy khi Brain sẵn sàng';
  }catch{b.note='Chưa đồng bộ khóa chạy · Kiểm tra mạng';b.runLockFailed=true;b.runLocked=true}
  finally{
   b.runLockBusy=false;
   if(b.lockAfter){b.lockAfter=false;setLocked(true)}
   else refresh();
  }
 }
 button.onclick=()=>setLocked(!b.runLocked);
 async function connectStudent(){
  if(granting||access||b.runLocked)return;
  if(document.hidden||!b.session?.synced||!brain()?.connected()||brain().running()){b.note='Chờ Studio đồng bộ và kết nối Brain';return}
  const auth=b.auth,id=++sequence,devices=config();
  granting=true;refresh();
  try{
   const {grant}=await api({...auth,action:'grant'});
   if(id!==sequence||auth!==b.auth||!b.session?.synced||b.busyHardware||b.runLocked||b.locked||document.hidden||!b.online||!brain()?.connected()||brain().running()||config()!==devices){
    await api({...auth,action:'revoke',grant});return;
   }
   access={...auth,grant,config:devices};lastBeat=Date.now();phase='ready';
   b.note='Học viên được chạy Brain của nhóm';b.frame.inert=true;
   b.p2p?.send({type:'access_changed'});
   poll(access);
  }catch(e){b.note=e.message}
  finally{granting=false;retryAt=Date.now()+1500;refresh()}
 };
 function blocked(){return access?(!safe(access)||phase!=='ready'):Date.now()<until}
 async function runTeacher(){
  if(blocked()||brain().running()||!b.session.synced)throw Error('Chờ đồng bộ');
  const grant=access,session=b.session;
  await brain().runShared(editor(),()=>grant===access&&(!grant||safe(grant))&&b.row.classList.contains('active')&&b.online&&b.session===session&&session.synced);
  started=Date.now();until=started+1000;
  if(access)phase='running';
 }
 return {setLocked,revoke,refresh,blocked,runTeacher,get enabled(){return !!access}};
}
