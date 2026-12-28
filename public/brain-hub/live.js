// The shared editor has no Bluetooth access. Submitted jobs are separate snapshots.
function collaborate(frame,auth,label,onDisconnect,p2p){
 const student=!!auth.client;
 let closed=false,revision=0,base,conflict,ready=false,beat=0,last='',idleUntil=0,lastMode='',goneCount=0,lastRehydrateReq=0;
 const edits=[];
 const pendingKey='brain-pending:'+auth.key+':'+(student?'student':'teacher');
 const lastWorkKey='brain-last-work:v1';
 let resumed=false;
 function countXmlBlocks(draftStr){
  try{
   const w=JSON.parse(draftStr)?.workspace||'';
   return (w.match(/<block\b/g)||[]).length;
  }catch{return 0}
 }
 function saveRollingBackup(draftStr){
  if(!student||!draftStr)return;
  try{
   const blocks=countXmlBlocks(draftStr);
   if(blocks>=2){
    localStorage.setItem(lastWorkKey,JSON.stringify({key:auth.key,at:Date.now(),blocks,draft:draftStr}));
   }
  }catch{}
 }
 function checkpoint(){
  if(closed)return;
  try{
   const draft=bridge()?.draft();
   if(!draft)return;
   saveRollingBackup(draft);
   if(base!==undefined&&draft===base)localStorage.removeItem(pendingKey);
   else localStorage.setItem(pendingKey,JSON.stringify({revision,draft}));
  }catch{notify('Không lưu được thay đổi trên máy')}
 }
 window.addEventListener('pagehide',checkpoint);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint()});
 let pointer=false,installed=false;
 const controls=document.createElement('div');
 controls.className='resolve';
 controls.hidden=true;
 const remote=document.createElement('button'),mine=document.createElement('button');
 remote.textContent='Nhận bản bên kia';mine.textContent='Dùng bản của tôi';
 controls.append(remote,mine);
 label.after(controls);
 function notify(text,ok=false){
  if(closed)return;
  if(text!==last){label.textContent=text;last=text}

  label.hidden=!student&&ok;
  ready=ok;
 }
 function bridge(){try{return frame.contentWindow?.brainBay}catch{return null}}
 function busy(){
  const doc=frame.contentDocument;
  return pointer||Date.now()<idleUntil||bridge()?.running()||
   !!doc?.querySelector('.blocklyDragging,.blocklyHtmlInput')||
   !!doc?.activeElement?.matches('input,textarea,[contenteditable=true]');
 }
 async function apply(data){
  const old=frame.inert;
  frame.inert=true;
  try{
   await bridge().applyDraft(data.draft);
   if(closed)return;
   edits.length=0;
   base=bridge().draft();
   revision=data.revision;
   conflict=null;controls.hidden=true;
  }finally{frame.inert=old}
 }
 remote.onclick=async()=>{
  if(!conflict||bridge()?.running())return;
  try{await apply(conflict)}catch(e){notify(e.message)}
 };
 mine.onclick=()=>{
  if(!conflict)return;
  edits.length=0;revision=conflict.revision;base=conflict.draft;
  conflict=null;controls.hidden=true;
 };
 let timer,inFlight=false,pending=false;
 function refresh(){
   if(closed)return;
   if(inFlight){pending=true;return}
   clearTimeout(timer);timer=setTimeout(tick,30);
 }
 async function tick(){
  inFlight=true;
  if(closed)return;
  let delay=650;
  try{
   const bay=bridge();
   if(!bay?.canvas()){notify('Đang mở Studio…');return}
   if(!resumed){
    resumed=true;
    let pendingEdit=null;
    try{pendingEdit=localStorage.getItem(pendingKey)}catch{}
    if(pendingEdit){
     try{
      const saved=JSON.parse(pendingEdit);
      if(saved?.draft){
       await bay.applyDraft(saved.draft);
       revision=saved.revision||0;
       base='';
       edits.push(bay.draft());
      }
     }catch{try{localStorage.removeItem(pendingKey)}catch{}}
    }
   }
   if(!installed){
    installed=true;
    const doc=frame.contentDocument;
    function capture(){
     if(closed||frame.inert||conflict||pointer||doc.querySelector('.blocklyDragging,.blocklyHtmlInput'))return;
     const value=bay.draft();
     if(!value)return;
     saveRollingBackup(value);
     if(base===undefined){
      try{localStorage.setItem(pendingKey,JSON.stringify({revision,draft:value}))}catch{}
      return;
     }
     if(value!==(edits.at(-1)||base)){
      edits.push(value);
      checkpoint();
      if(edits.length>80)edits.shift();
     }
    }
    for(const event of ['pointerup','keyup','change'])doc.addEventListener(event,()=>setTimeout(capture,25),true);
    doc.addEventListener('pointerdown',()=>pointer=true,true);
    for(const type of ['pointerup','pointercancel','keydown','input']){
     doc.addEventListener(type,()=>{pointer=false;idleUntil=Date.now()+110;setTimeout(refresh,115)},true);
    }
    frame.contentWindow.addEventListener('blur',()=>pointer=false);
   }
   if(p2p?.isOpen?.())delay=25000;
   if(!student&&frame.closest('[hidden]'))delay=p2p?.isOpen?.()?30000:1800;
   const blocked=busy()||conflict;
   // Retry just after the drag/input settles, before the long P2P heartbeat.
   if(blocked&&!conflict)delay=350;
   if(blocked&&(!student||Date.now()-beat<3000))return;
   const local=bay.draft();
   if(!local)return;
   const draft=!blocked&&(student||revision>0)?(edits[0]||(local!==base?local:undefined)):undefined;
   const result=await api({...auth,action:student?'live':'edit',revision,draft});
   if(closed)return;
   beat=Date.now();
   goneCount=0;
   if(conflict||blocked)return;
   if(result.draft){
    const modeChanged=!!(result.mode&&lastMode&&result.mode!==lastMode);
    if(result.mode)lastMode=result.mode;
    const lockedSync=student&&!!result.locked;
    if(!modeChanged&&!lockedSync&&busy()){delay=350;return}
    const now=bay.draft();
    if(modeChanged||lockedSync){
     localStorage.removeItem(pendingKey);
     await apply(result);
    }else if(now===result.draft){edits.length=0;base=now;revision=result.revision}
    else if((base!==undefined&&now!==base)||now!==local){
     conflict=result;controls.hidden=false;
     notify('Hai máy cùng sửa. Chọn bản cần giữ.');
     return;
    }else await apply(result);
   }else{
    if(result.mode)lastMode=result.mode;
    revision=result.revision;
    if(draft){
     // Publish only committed revisions so an immediate reply edits the same version.
     if(p2p?.isOpen?.())p2p.send({type:'draft',draft,revision});
     base=draft;if(edits[0]===draft)edits.shift();if(edits.length)delay=40}
   }
   if(revision){
    try{if(!edits.length&&bay.draft()===base&&localStorage.getItem(pendingKey))localStorage.removeItem(pendingKey)}catch{}
    if(!(student&&result.locked))frame.inert=false;
    const p2pTag=p2p?.isOpen?.()?(' · ⚡ '+(p2p.getPath?.()||'LAN P2P')):'';
    notify(student?(result.locked?'🔒 Màn hình đang bị khóa · Chỉ xem':'Đã kết nối Studio'+p2pTag):('Đang cùng sửa · Quyền chạy do giáo viên quản lý'+p2pTag),true);
   }
  }catch(e){
   delay=1700;
   const fatal=/hết hạn|không có quyền/.test(e.message);
   if(fatal){
    const explicitlyClosed=e.message.includes('đã đóng phiên')||e.message.includes('không có quyền');
    if(explicitlyClosed){
     checkpoint();
     notify(e.message);
     closed=true;controls.hidden=true;
     onDisconnect?.(e.message);
     return;
    }
    checkpoint();
    if(student&&Date.now()-lastRehydrateReq>6000){
     lastRehydrateReq=Date.now();
     if(p2p?.isOpen?.())p2p.send({type:'rehydrate_req',client:auth.client});
     let curDraft;
     try{curDraft=bridge()?.draft()}catch{}
     api({action:'student_rehydrate',key:auth.key,client:auth.client,draft:curDraft,revision:revision||1}).catch(()=>{});
    }
    if(p2p?.isOpen?.()){
     goneCount=0;
     delay=12000;
    }else{
     goneCount=Math.min(goneCount+1,12);
     notify('⚡ Mạng chập chờn · Đang tự nối lại (bài làm vẫn được giữ an toàn)');
     delay=Math.min(5000,1000*goneCount);
    }
   }else{
    checkpoint();
    goneCount=0;
    notify(e instanceof TypeError?'⚡ Mất Wi-Fi tạm thời · Đang tự nối lại (bài làm vẫn lưu trên máy)':'Chưa đồng bộ · '+e.message);
   }
  }finally{inFlight=false;if(!closed)timer=setTimeout(tick,pending?40:delay);pending=false}
 }
 async function receiveP2P(msg){
  if(closed||!msg||typeof msg.draft!=='string')return;
  const bay=bridge();
  if(!bay?.canvas?.())return;
  if(!msg.force&&msg.revision&&msg.revision<=revision)return;
  if(!msg.force&&(busy()||inFlight||edits.length||conflict)){refresh();return}
  try{
   if(msg.force){
    try{localStorage.removeItem(pendingKey)}catch{}
    edits.length=0;
    conflict=null;
    controls.hidden=true;
    if(msg.mode)lastMode=msg.mode;
   }
   const now=bay.draft();
   if(now===msg.draft){
    if(msg.revision)revision=msg.revision;
    base=now;
    return;
   }
   await apply({draft:msg.draft,revision:msg.revision||revision});
  }catch{}
 }
 if(!student)frame.inert=true;
 tick();
 return {refresh,receiveP2P,checkpoint,get revision(){return revision},get synced(){return ready&&!edits.length&&!closed&&!conflict&&!busy()&&bridge()?.draft()===base},get ready(){return ready},close(keepLocal=false){clearTimeout(timer);window.removeEventListener('pagehide',checkpoint);if(!keepLocal){try{localStorage.removeItem(pendingKey)}catch{}}closed=true;controls.remove()}};
}
