/* Brain Hub WebRTC P2P Direct LAN DataChannel (with automatic HTTP relay fallback) */
(function(){
 'use strict';

 const ICE_CONFIG={iceServers:[{urls:'stun:stun.l.google.com:19302'}]};

 function supported(){
  return typeof window.RTCPeerConnection==='function';
 }

 async function detectPath(pc){
  try{
   const stats=await pc.getStats();
   let activePair=null;
   stats.forEach(s=>{
    if(s.type==='candidate-pair'&&(s.selected||s.nominated)&&s.state==='succeeded')activePair=s;
   });
   if(!activePair)return 'P2P';
   const local=stats.get(activePair.localCandidateId);
   const remote=stats.get(activePair.remoteCandidateId);
   if(local?.candidateType==='host'||remote?.candidateType==='host')return 'LAN P2P';
   return 'P2P';
  }catch{return 'P2P'}
 }

 function createPeer({role,auth,onMessage,onState}){
  if(!supported()){
   return {send:()=>false,isOpen:()=>false,getPath:()=>'',close(){}};
  }

  let pc=null,dc=null,closed=false,open=false,path='',pollTimer=null,failCount=0,reconnectAttempts=0,signalStartedAt=0;
  let localIce=[],remoteIceSeen=new Set(),remoteSet=false,offerSent=false,answerSent=false,epoch=0,acceptedOffer="";

  function setState(nextOpen,nextPath=''){
   if(open===nextOpen&&path===nextPath)return;
   open=nextOpen;
   path=nextPath;
   onState?.({open,path});
  }

  function bindChannel(channel){
   dc=channel;
   dc.onopen=async()=>{
    if(closed)return;
    clearTimeout(pollTimer);
    reconnectAttempts=0;
    const p=await detectPath(pc);
    if(!closed&&channel===dc&&channel.readyState==="open")setState(true,p);
   };
   dc.onclose=()=>{
    setState(false,'');
    if(!closed)scheduleReconnect();
   };
   dc.onerror=()=>{setState(false,'')};
   dc.onmessage=e=>{
    if(closed)return;
    try{
     const msg=JSON.parse(e.data);
     if(msg&&typeof msg==='object')onMessage?.(msg);
    }catch{}
   };
  }

  function cleanupPc(){
   clearTimeout(pollTimer);
   if(dc)dc.onclose=dc.onopen=dc.onmessage=dc.onerror=null;
   if(pc)pc.onconnectionstatechange=pc.onicecandidate=pc.ondatachannel=null;
   try{dc?.close()}catch{}
   try{pc?.close()}catch{}
   dc=null;pc=null;
   localIce=[];remoteIceSeen=new Set();remoteSet=false;offerSent=false;answerSent=false;
   setState(false,'');
  }

  function scheduleReconnect(){
   clearTimeout(pollTimer);
   if(closed)return;
   // Exponential backoff when school Wi-Fi has AP isolation so we don't spam signaling forever
   const delay=Math.min(60000,2500*Math.pow(2,Math.min(5,reconnectAttempts++)));
   pollTimer=setTimeout(()=>{if(!closed)start(true)},delay);
  }

  async function addRemoteIce(list){
   if(!pc||!remoteSet||!Array.isArray(list))return;
   for(const raw of list){
    if(remoteIceSeen.has(raw))continue;
    remoteIceSeen.add(raw);
    try{await pc.addIceCandidate(JSON.parse(raw))}catch{}
   }
  }

  async function flushHost(reset=false){
   if(closed||!pc)return;
   try{
    const batch=localIce.splice(0,localIce.length);
    const body={...auth,action:'rtc_host',reset:reset||undefined,ice:batch.length?batch:undefined};
    if(!offerSent&&pc.localDescription){
     body.offer=JSON.stringify(pc.localDescription);
     offerSent=true;
    }
    const res=await api(body);
    if(closed||!pc)return;
    failCount=0;
    if(res.epoch)epoch=res.epoch;
    if(res.answer&&!remoteSet){
     await pc.setRemoteDescription(JSON.parse(res.answer));
     remoteSet=true;
    }
    if(remoteSet)await addRemoteIce(res.ice);
   }catch(e){
    if(/hết hạn|không có quyền/.test(e?.message||'')){
     if(++failCount>=12){closed=true;cleanupPc();return}
    }else failCount=Math.min(failCount+1,6);
   }
   if(!closed&&!open){
    clearTimeout(pollTimer);
    if(signalStartedAt&&Date.now()-signalStartedAt>18000){
     cleanupPc();
     scheduleReconnect();
     return;
    }
    const delay=failCount?Math.min(6000,550*Math.pow(2,failCount)):600;
    if(failCount)offerSent=false;
    pollTimer=setTimeout(()=>flushHost(false),delay);
   }
  }

  async function flushGuest(){
   if(closed||!pc)return;
   try{
    const batch=localIce.splice(0,localIce.length);
    const body={...auth,action:'rtc_guest',ice:batch.length?batch:undefined};
    if(!answerSent&&pc.localDescription){
     body.answer=JSON.stringify(pc.localDescription);
     answerSent=true;
    }
    const res=await api(body);
    if(closed||!pc)return;
    failCount=0;
    if((res.epoch&&epoch&&res.epoch!==epoch)||(remoteSet&&res.offer&&acceptedOffer!==res.offer)){
     start(false);
     return;
    }
    if(res.epoch)epoch=res.epoch;
    if(res.offer&&!remoteSet){
     await pc.setRemoteDescription(JSON.parse(res.offer));acceptedOffer=res.offer;
     remoteSet=true;
     const answer=await pc.createAnswer();
     await pc.setLocalDescription(answer);
     const ansBatch=localIce.splice(0,localIce.length);
     answerSent=true;
     await api({...auth,action:'rtc_guest',answer:JSON.stringify(pc.localDescription),ice:ansBatch.length?ansBatch:undefined});
    }
    if(remoteSet)await addRemoteIce(res.ice);
   }catch(e){
    if(/hết hạn|không có quyền/.test(e?.message||'')){
     if(++failCount>=12){closed=true;cleanupPc();return}
    }else failCount=Math.min(failCount+1,6);
   }
   if(!closed&&!open){
    clearTimeout(pollTimer);
    if(signalStartedAt&&Date.now()-signalStartedAt>18000){
     cleanupPc();
     scheduleReconnect();
     return;
    }
    const delay=failCount?Math.min(6000,550*Math.pow(2,failCount)):600;
    pollTimer=setTimeout(flushGuest,delay);
   }
  }

  async function start(reset=false){
   cleanupPc();
   epoch=0;
   signalStartedAt=Date.now();
   if(closed)return;
   try{
    pc=new RTCPeerConnection(ICE_CONFIG);
    pc.onicecandidate=e=>{
     if(closed||!e.candidate)return;
     localIce.push(JSON.stringify(e.candidate));
    };
    pc.onconnectionstatechange=()=>{
     if(!pc)return;
     if(pc.connectionState==='failed'||pc.connectionState==='disconnected'){
      setState(false,'');
      if(!closed)scheduleReconnect();
     }
    };
    if(role==='host'){
     bindChannel(pc.createDataChannel('brain-lan',{ordered:true}));
     const offer=await pc.createOffer();
     await pc.setLocalDescription(offer);
     flushHost(reset);
    }else{
     pc.ondatachannel=e=>bindChannel(e.channel);
     flushGuest();
    }
   }catch{
    setState(false,'');
   }
  }

  start(role==='host');

  return {
   send(msg){
    if(!open||!dc||dc.readyState!=='open'||dc.bufferedAmount>524288)return false;
    try{
     const payload=JSON.stringify(msg);
     if(payload.length>220000)return false;
     dc.send(payload);
     return true;
    }catch{return false}
   },
   isOpen(){return open&&dc?.readyState==='open'},
   getPath(){return path},
   close(){
    closed=true;
    cleanupPc();
   }
  };
 }

 window.brainP2P={
  supported,
  createHost:opts=>createPeer({...opts,role:'host'}),
  createGuest:opts=>createPeer({...opts,role:'guest'})
 };
})();
