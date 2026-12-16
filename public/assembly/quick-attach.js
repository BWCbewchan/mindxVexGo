import {layeredPin,pinLayers} from './pin-layers.js';
import {assemblyMatingContext,occupiedAssemblyReferences} from './assembly-mating.js';
import {partPreviewSrc} from './part-preview.js?v=library-color-75';
import {assetUrl,PLATFORM} from './platform.js';
import {createQuickTargetMarker,clipQuickPointTargets} from './quick-target-marker.js';
import {seatedConnections} from './assembly-review.js';
import {driveBorePriority,shaftTravel,compatibleReferences,insertionLimit,recommendedInsertionDepth} from './connector-policy.js?v=drive-116';
import * as THREE from 'three';
import {matingPose,worldReference,attachmentReferences,nearestMate} from './mating.js?v=fit-tolerance-36';
import {axialInterval,freeStations,describeReference,reachableDepth} from './axis-stations.js';
import {markerWorldSize,nearestScreenMarker,screenPoint} from './attachment-indicator.js?v=attach-points-103';
export async function installQuickAttach(api){
 const allRefs=api.references||(await(await fetch(assetUrl('connectors.json?v=iq-pin-28'), {cache:'no-store'})).json()).parts;
 const references=new Proxy(allRefs,{get:(target,key)=>attachmentReferences(target[key]||[])});
 let points=[],owner=null,state=null,ghost=null,token=0,pending=null;
 const targetMarker=createQuickTargetMarker(api);
 const panel=document.createElement('section');panel.className='quick-attach';panel.hidden=true;panel.innerHTML='<h3 id="quick-heading">Gắn nhanh</h3><button id="quick-close" aria-label="Đóng gắn nhanh">×</button><p id="quick-structure" class="quick-structure" hidden></p><ol class="quick-steps" aria-label="Các bước gắn"><li data-step="1" aria-current="step">Chọn chi tiết</li><li data-step="2">Chọn vị trí</li><li data-step="3">Gắn</li></ol><input id="quick-search" type="search" placeholder="Tìm chi tiết…" aria-label="Tìm chi tiết gắn được"><div id="quick-options"></div><div id="quick-preview" hidden><p id="quick-description"></p><p id="quick-connection-feedback" role="status"></p><div id="quick-station-row" class="quick-station-row" hidden><div class="quick-station-head"><span>Vị trí dọc trục</span><output id="quick-station-label"></output></div><div class="quick-station-nav"><button id="quick-station-prev" type="button" aria-label="Vị trí gần đầu trục hơn">◀</button><div id="quick-stations" role="group" aria-label="Các vị trí trống dọc trục"></div><button id="quick-station-next" type="button" aria-label="Vị trí sâu hơn trên trục">▶</button></div></div><label>Điểm gắn trên chi tiết mới<select id="quick-mount" aria-label="Lỗ hoặc đầu chốt dùng để gắn"></select></label><p id="quick-error" role="status" hidden></p><details class="quick-advanced"><summary>Tinh chỉnh</summary><label>Độ sâu (mm)<input id="quick-depth" type="number" min="0" max="30" step="0.5"></label><label>Xoay (°)<input id="quick-angle" aria-label="Góc xoay bản xem trước" type="number" step="15" value="0"></label><button id="quick-move" aria-pressed="false">↔ Kéo bản xem trước</button></details><div class="quick-actions"><button id="quick-turn">Xoay 90°</button><button id="quick-end">Đổi lỗ / đầu</button><button id="quick-apply-next" type="button">Gắn &amp; tiếp tục</button><button id="quick-apply" class="primary">Gắn vào đây</button></div></div><p class="hint">Chốt dài ưu tiên lớp trong trước. Trên chốt hoặc trục, bấm ô số hoặc chấm xanh trên trục để chọn. Bấm vào thân trục để mở gắn nhanh đúng chỗ đó.</p>';
 document.body.append(panel);panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','false');panel.setAttribute('aria-labelledby','quick-heading');const $=id=>document.getElementById(id);
 const existing=document.createElement('button');existing.id='quick-connect-existing';existing.type='button';existing.textContent='Ghép cụm này với chi tiết đang có…';existing.onclick=()=>{if(!state||api.busy())return;const id=state.fixedId,ref=state.ref.id;close();api.connectExisting?.(id,ref);};$('quick-search').before(existing);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const c=canvas.getContext('2d');c.fillStyle='#16a968';c.beginPath();c.arc(32,32,22,0,7);c.fill();c.lineWidth=5;c.strokeStyle='white';c.stroke();c.beginPath();c.moveTo(21,32);c.lineTo(43,32);c.moveTo(32,21);c.lineTo(32,43);c.stroke();const texture=new THREE.CanvasTexture(canvas);
 function clear(){for(const point of points){api.scene.remove(point);point.material.dispose();point.userData.button?.remove();}points=[];}

 let windowDrag=null;
 function placePanel(){const r=panel.getBoundingClientRect();const top=Math.max(8,Math.min(innerHeight-r.height-8,parseFloat(panel.style.top)||80));const left=Math.max(8,Math.min(innerWidth-r.width-8,parseFloat(panel.style.left)||innerWidth-r.width-24));panel.style.left=left+'px';panel.style.top=top+'px';}
 $('quick-heading').addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();const r=panel.getBoundingClientRect();windowDrag={pointer:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top};e.currentTarget.setPointerCapture(e.pointerId);});
 $('quick-heading').addEventListener('pointermove',e=>{if(!windowDrag||windowDrag.pointer!==e.pointerId)return;panel.style.left=windowDrag.left+e.clientX-windowDrag.x+'px';panel.style.top=windowDrag.top+e.clientY-windowDrag.y+'px';placePanel();});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])$('quick-heading').addEventListener(type,()=>{windowDrag=null;});
 window.addEventListener('resize',()=>{if(!panel.hidden)placePanel();});
 panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();document.getElementById('viewport').focus({preventScroll:true});}});
 function close({restore=true,quiet=false}={}){
  const previous=state;targetMarker.clear();clearDots();surfaceDrag=null;if(api.orbit)api.orbit.enabled=true;if(ghost&&api.controls.object===ghost)api.controls.detach();token++;clear();if(ghost){api.scene.remove(ghost);ghost=null;}state=null;pending=null;panel.hidden=true;$('quick-preview').hidden=true;owner=null;
  for(const el of $('transforms').querySelectorAll('input'))el.disabled=false;
  if(restore&&previous){if(previous.selection&&api.restoreSelection)api.restoreSelection(previous.selection);else if(api.objects.has(previous.fixedId))api.select(previous.fixedId);}
  if(previous&&!quiet)api.status('Đã hủy xem trước. Mô hình không đổi.');
 }
 function sync(){
  if(state||api.busy()||api.preview()||api.connectActive()){clear();owner=null;return;}
  // Group selection controls movement; connection markers belong only to its active member.
  const activeId=api.selected(),parts=api.project().parts;
  const visible=id=>api.objects.get(id)?.visible&&!api.isLocked?.(id);
  const active=parts.find(p=>p.id===activeId);
  if(!active||!visible(activeId)){if(owner!==null)clear();owner=null;return;}
  // Occupancy can change when a neighbour moves without changing the selection.
  if(owner?.id===activeId&&owner.poses.length===parts.length&&
   owner.ends.every(id=>owner.visible.get(id)===visible(id))&&
   parts.every((p,i)=>{
    const pose=owner.poses[i];
    return p.id===pose.id&&p.sku===pose.sku&&p.position.every((x,j)=>x===pose.position[j])&&p.rotation.every((x,j)=>x===pose.rotation[j]);
   }))return;
  const context=assemblyMatingContext(parts,allRefs);
  clear();
  const occupied=occupiedAssemblyReferences(context);
  const ends=new Set(),shown=new Set();
  function marker(part,ref,exposed=false){
   const key=part.id+'|'+ref.id;
   if(shown.has(key)||occupied.has(key)||ref.internalFace)return;
   shown.add(key);
   const seats=layeredPin(ref)?pinLayers(ref,occupied.layers.get(key)).reverse():[undefined];
   for(const depth of seats)drawMarker(part,ref,exposed,depth,seats.length);
  }
  function drawMarker(part,ref,exposed,depth,count){
   const point=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,depthTest:false,depthWrite:false,transparent:true,opacity:.8})),world=worldReference(part,ref);
   if(depth!==undefined){
    // Halfway along the exposed land. The actual mate uses the entry face.
    world.point.addScaledVector(world.normal,ref.depth/2-depth);
    point.userData.depth=depth;
   }
   point.position.copy(world.point.multiplyScalar(.001));point.renderOrder=25;point.userData.ref=ref;point.userData.partId=part.id;point.userData.normal=world.normal;
   const button=document.createElement('button');button.className='quick-point-hit';button.dataset.partId=part.id;button.dataset.refId=ref.id;button.dataset.refKind=ref.kind;
   button.setAttribute('aria-label',ref.label?`Quick attach at ${ref.label}`:`Quick attach at ${ref.kind} ${ref.id}`);button.title=(part.label||part.sku)+' · '+(ref.label||ref.kind+' '+ref.id);
   if(depth!==undefined||exposed){
    button.dataset.exposedPin='true';
    if(depth!==undefined)button.dataset.depth=String(depth);
    const seat=depth===undefined?'Đầu ngắn':`Lớp ${pinLayers(ref).reverse().indexOf(depth)+1} từ gờ chốt`;
    button.title=`${seat} · còn ${count} lớp ở đầu này · chọn chi tiết có lỗ`;
    button.setAttribute('aria-label',button.title);
    point.renderOrder=28;
   }
   button.onclick=e=>{e.stopPropagation();if(e.ctrlKey||e.metaKey||e.shiftKey){api.select(part.id,true);return;}open(ref,part.id,{depth});};
   api.canvas.parentNode.append(button);point.userData.button=button;points.push(point);api.scene.add(point);
  }

  // Resolve the protruding end to its actual owner, even on an imported model
  // that has geometry but no saved mate. Never offer unrelated group members.
  for(const c of context.contacts){
   if(c.part!==activeId)continue;
   const pin=context.byId.get(c.target);
   const tip=allRefs[pin.sku]?.find(r=>r.id===c.targetRef);
   if(!tip||tip.profile||ends.has(pin.id))continue;
   const tips=references[pin.sku].filter(r=>r.kind==='pin'&&!r.profile&&!r.internalFace);
   if(!tips.some(layeredPin))continue;
   ends.add(pin.id);
   if(visible(pin.id))for(const end of tips)marker(pin,end,true);
  }
  for(const ref of references[active.sku])marker(active,ref);
  const poses=parts.map(({id,sku,position,rotation})=>({id,sku,position:[...position],rotation:[...rotation]}));
  owner={poses,id:activeId,ends:[...ends],visible:new Map([...ends].map(id=>[id,visible(id)]))};
 }
 function open(ref,fixedId=api.selected(),options={}){
  if(api.busy()||api.preview()||api.connectActive()||api.isLocked?.(fixedId))return;
  const fixed=api.project().parts.find(p=>p.id===fixedId);if(!fixed||!api.objects.get(fixedId)?.visible)return;
  const selection=api.captureSelection?.();close({restore:false,quiet:true});
  state={fixedId:fixed.id,fixedSku:fixed.sku,ref,twist:0,choice:null,index:0,selection};targetMarker.show(fixed,ref);clear();api.controls.detach();api.box.visible=false;panel.hidden=false;
  $('quick-search').value='';$('quick-preview').hidden=true;$('quick-heading').textContent=ref.kind==='hole'?'Chọn chốt cho lỗ này':'Chọn chi tiết gắn vào '+(ref.profile?'trục':'chốt')+' này';api.status('Chọn một chi tiết để xem trước tại điểm gắn.');state.preferDepth=options.depth;describe();setStep(1);
  for(const el of $('transforms').querySelectorAll('input'))el.disabled=true;renderChoices();placePanel();$('quick-search').focus({preventScroll:true});
 }
 function shaftAt(part,point){let best=null;const pinPart=api.catalog.find(p=>p.id===part.sku)?.kind==='pin';
  for(const ref of references[part.sku]||[]){if(ref.kind!=='pin'||!(ref.profile||pinPart||layeredPin(ref)))continue;const travel=ref.maxDepth??ref.depth;if(!(travel>8))continue;const w=worldReference(part,ref),tip=w.point.multiplyScalar(.001),dir=w.normal.clone().negate(),v=point.clone().sub(tip),t=v.dot(dir),radial=v.addScaledVector(dir,-t).length();if(t<0||t*1000>travel||radial>.008)continue;if(!best||t<best.t)best={ref,t,depth:t*1000};}
  return best;}
 function compatible(part){return (references[part.id]||[]).filter(r=>compatibleReferences(r,state.ref,part.id,state.fixedSku));}
 function renderChoices(){if(!state)return;const list=$('quick-options');list.replaceChildren();const query=$('quick-search').value.toLowerCase();const rows=api.catalog.filter(p=>compatible(p).length&&(p.id+' '+p.name).toLowerCase().includes(query));rows.sort((a,b)=>{const pure=p=>(references[p.id]||[]).some(r=>r.kind==='hole')?1:0;return state.ref.kind==='hole'?pure(a)-pure(b):0;});for(const part of rows){const b=document.createElement('button'),img=document.createElement('img'),label=document.createElement('span');img.src=partPreviewSrc(PLATFORM.id,part.id);img.alt='';img.loading='lazy';label.textContent=part.name+' · '+part.id;b.append(img,label);b.setAttribute('aria-pressed',String(state.choice?.id===part.id));b.onclick=()=>choose(part);list.append(b);}if(!rows.length){list.textContent='Không tìm thấy chi tiết có lỗ hoặc chốt tương thích với điểm đã chọn.';}}
 // On the blue IQ pin, prefer a clear sensor face that seats adjacent pins too.
 // Only run on initial selection. Manual changes to hole or angle stay explicit.
 function chooseSensorMount(fixed){
  if(state.fixedSku!=='228-2500-060'||!/^228-(2677|301[0124]|7082|7106)$/.test(state.choice.id))return;
  const parts=api.project().parts,sku=state.choice.id;
  const pins=parts.filter(p=>p.sku===fixed.sku&&Math.hypot(...p.position.map((v,i)=>v-fixed.position[i]))<65);
  const base={id:'quick-preview',sku,position:[0,0,0],rotation:[0,0,0]};
  const options=[];
  for(const twist of [0,90,180,270]){
   for(const [index,hole] of state.matches.entries()){
    const depth=recommendedInsertionDepth(hole,state.ref,sku,fixed.sku);
    const pose=matingPose(base,hole,fixed,state.ref,{depth,twist,references:allRefs});
    const candidate={...base,...pose};
    const contacts=seatedConnections([candidate,...pins],references).filter(c=>c.part===candidate.id);
    const count=new Set(contacts.map(c=>c.target)).size;
    if(count)options.push({index,twist,count,candidate});
   }
  }
  const extraObjects=new Map([[base.id,ghost]]);
  for(const option of options.sort((a,b)=>b.count-a.count)){
   api.transform(ghost,option.candidate);
   if(api.checkSnap([...parts,option.candidate],[base.id],{extraObjects}).ok){
    state.index=option.index;
    state.twist=option.twist;
    return;
   }
  }
 }
 async function choose(part){if(!state)return;const request=++token;state.choice=part;state.loading=true;pending=null;if(ghost){if(api.controls.object===ghost)api.controls.detach();api.scene.remove(ghost);ghost=null;}state.twist=0;state.index=0;state.moving=false;$('quick-move').setAttribute('aria-pressed','false');if(api.controls.object===ghost)api.controls.detach();const fixed=api.project().parts.find(p=>p.id===state.fixedId),desired=worldReference(fixed,state.ref).normal.negate();state.matches=compatible(part).sort((a,b)=>{const score=r=>{const n=new THREE.Vector3().fromArray(r.normal);return driveBorePriority(state.ref,r,part.id,allRefs[part.id])*10000+n.dot(desired)*1000+(r.kind==='pin'?n.dot(new THREE.Vector3().fromArray(r.point)):-new THREE.Vector3().fromArray(r.point).length());};return score(b)-score(a);});$('quick-mount').replaceChildren();for(const [index,ref] of state.matches.entries()){const option=document.createElement('option');option.value=String(index);option.textContent=`${ref.kind==='hole'?'Lỗ gắn':'Đầu chốt'} ${ref.id}`+(ref.label?` · ${ref.label}`:'');$('quick-mount').append(option);}$('quick-error').hidden=true;$('quick-apply').disabled=true;api.status('Đang tải bản xem trước…');try{const obj=await api.model(part.id);if(request!==token||!state)return;if(ghost)api.scene.remove(ghost);ghost=obj;state.loading=false;api.scene.add(ghost);chooseSensorMount(fixed);$('quick-depth').value=recommendedInsertionDepth(state.matches[state.index],state.ref,state.choice.id,state.fixedSku).toFixed(2);$('quick-preview').hidden=false;computeStations(true);renderChoices();update();setStep(2);$('quick-move').click();}catch(error){if(request===token)blockAttachment('Không tải được bản xem trước: '+error.message);}}
 // --- Positions along a shaft: VEX shafts carry hubs, spacers and beams anywhere along their length ---
 let dots=[],attachNext=false;const dotGeometry=new THREE.SphereGeometry(.0013,16,12);
 function axis(){const fixed=api.project().parts.find(p=>p.id===state.fixedId),w=worldReference(fixed,state.ref);return {fixed,tip:w.point.multiplyScalar(.001),dir:w.normal.clone().negate()};}
 // Shafts (keyed) and long connector pins accept a part at several depths; standoff bodies do not.
 function slides(){if(state?.ref?.kind!=='pin')return false;const travel=state.ref.maxDepth??state.ref.depth;if(!(travel>8))return false;return layeredPin(state.ref)||!!state.ref.profile||api.catalog.find(p=>p.id===state.fixedSku)?.kind==='pin';}
 // Intersect the shaft with each mesh in local coordinates. A rotated
 // beam's world-aligned box can otherwise block an entirely empty shaft.
 function shaftSpan(object,tip,dir){
  let near=Infinity,far=-Infinity;
  object.updateWorldMatrix(true,true);
  object.traverseVisible(mesh=>{
   if(!mesh.isMesh||mesh.userData.guideAnnotation)return;
   const g=mesh.geometry;
   if(!g.boundingBox)g.computeBoundingBox();
   const inv=mesh.matrixWorld.clone().invert();
   const origin=tip.clone().applyMatrix4(inv);
   const delta=tip.clone().addScaledVector(dir,.001).applyMatrix4(inv).sub(origin);
   let lo=-Infinity,hi=Infinity;
   for(const key of ['x','y','z']){
    const min=g.boundingBox.min[key]-origin[key],max=g.boundingBox.max[key]-origin[key];
    if(Math.abs(delta[key])<1e-10){if(min>0||max<0)return;continue;}
    const a=min/delta[key],b=max/delta[key];
    lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
   }
   if(hi>lo){near=Math.min(near,lo);far=Math.max(far,hi);}
  });
  return near<far?[near,far]:null;
 }
 // A hub can be wider than the bore. Check the limiting position against
 // the same mesh fit used on commit, then refine only if it fails.
 function refineShaftLimit(fixed,hole,start,limit){
  if(!api.checkSnap||limit<start)return limit;
  const base={id:'quick-preview',sku:state.choice.id,position:[0,0,0],rotation:[0,0,0]};
  const extraObjects=new Map([[base.id,ghost]]);
  const fits=depth=>{
   const pose=matingPose(base,hole,fixed,state.ref,{depth,twist:state.twist,references:allRefs});
   api.transform(ghost,pose);
   ghost.updateMatrixWorld(true);
   return api.checkSnap([...api.project().parts,{...base,...pose}],[base.id],{extraObjects}).ok;
  };
  if(fits(limit))return limit;
  let hi=limit,lo=Math.max(start,hi-2);
  while(!fits(lo)){
   if(lo<=start)return -1;
   hi=lo;lo=Math.max(start,lo-Math.max(4,limit-lo));
  }
  for(let i=0;i<8&&hi-lo>.05;i++){
   const mid=(hi+lo)/2;
   if(fits(mid))lo=mid;else hi=mid;
  }
  return Math.floor(lo*100)/100;
 }
 function computeStations(pick=false){
  if(!state)return;state.stations=[];state.occupied=0;state.reachable=null;
  const movingRef=state.matches?.[state.index];
  if(ghost&&movingRef?.kind==='hole'&&slides()){
   const used=occupiedAssemblyReferences(assemblyMatingContext(api.project().parts,allRefs));
   const limit=shaftTravel(used,{id:state.fixedId},state.ref,movingRef),start=state.ref.profile==='square-drive'&&movingRef.id!=='motor-output'?Math.min(limit,movingRef.depth):recommendedInsertionDepth(movingRef,state.ref,state.choice.id,state.fixedSku),{fixed,tip,dir}=axis();
   api.transform(ghost,matingPose({sku:state.choice.id,position:[0,0,0],rotation:[0,0,0]},movingRef,fixed,state.ref,{depth:start,twist:state.twist,references:allRefs}));ghost.updateMatrixWorld(true);
   const candidate=shaftSpan(ghost,tip,dir)||axialInterval(new THREE.Box3().setFromObject(ghost),tip,dir);
   const occupied=[];
   for(const part of api.project().parts){
    if(part.id===fixed.id)continue;
    const obj=api.objects.get(part.id);
    if(!obj)continue;
    const span=shaftSpan(obj,tip,dir);
    if(span&&span[1]>.05&&span[0]<insertionLimit(movingRef,state.ref))occupied.push(span);
   }
   state.occupied=occupied.length;
   state.reachable=reachableDepth(start,limit,candidate,occupied);
   if(layeredPin(state.ref)){
    const free=used.layers.get(fixed.id+'|'+state.ref.id)??limit;
    state.stations=pinLayers(state.ref,Math.min(state.reachable,free,limit));
    state.reachable=state.stations.at(-1)??-1;
   }else{
   if(state.ref.profile==='square-drive'&&occupied.length)
    state.reachable=refineShaftLimit(fixed,movingRef,start,state.reachable);
   state.stations=freeStations({start,limit:state.reachable,candidate,occupied});
   if(state.reachable>=start&&state.reachable-(state.stations.at(-1)??0)>.1)state.stations.push(state.reachable);
   }
  }
  if(pick&&state.stations.length){
   const want=state.preferDepth;let index=layeredPin(state.ref)?state.stations.length-1:0;
   if(Number.isFinite(want)){let best=Infinity;state.stations.forEach((d,i)=>{if(Math.abs(d-want)<best){best=Math.abs(d-want);index=i;}});}
   $('quick-depth').value=state.stations[index].toFixed(2);
  }else if(pick&&slides()&&movingRef?.kind==='hole'){$('quick-error').textContent='Trục này không còn chỗ trống cho chi tiết này. Chọn chi tiết mỏng hơn hoặc trục khác.';$('quick-error').hidden=false;}
  renderStations();describe();
 }
 function renderStations(){
  const box=$('quick-stations'),list=state?.stations||[];box.replaceChildren();const layers=layeredPin(state?.ref)?pinLayers(state.ref):null;
  $('quick-station-row').hidden=layers?!list.length:list.length<2;
  panel.querySelector('.quick-station-head span').textContent=layers?'Lớp còn trống':'Vị trí dọc trục';
  list.forEach((d,i)=>{const b=document.createElement('button');b.type='button';b.textContent=String(layers?layers.length-i:i+1);b.dataset.depth=String(d);b.title=`Cách đầu trục ${d.toFixed(1)} mm`;b.setAttribute('aria-label',`Vị trí ${b.textContent}, cách đầu trục ${d.toFixed(1)} mm`);b.onclick=()=>setStation(i);box.append(b);});
  clearDots();if(!list.length||!layers&&list.length<2)return;const {tip,dir}=axis();
  list.forEach((d,i)=>{const m=new THREE.Mesh(dotGeometry,new THREE.MeshBasicMaterial({color:0x23ca7b,depthTest:false,depthWrite:false,transparent:true,opacity:.9}));m.position.copy(tip).addScaledVector(dir,d/1000);m.renderOrder=40;m.userData.station=i;api.scene.add(m);dots.push(m);});
 }
 function clearDots(){for(const d of dots){api.scene.remove(d);d.material.dispose();}dots=[];}
 function currentStation(){const d=Number($('quick-depth').value);let best=-1,error=Infinity;(state?.stations||[]).forEach((s,i)=>{if(Math.abs(s-d)<error){error=Math.abs(s-d);best=i;}});return error<.6?best:-1;}
 function setStation(i){if(!state?.stations?.length)return;i=Math.max(0,Math.min(state.stations.length-1,i));$('quick-depth').value=state.stations[i].toFixed(2);$('quick-error').hidden=true;update();}
 function showStation(depth){
  const list=state?.stations||[],current=currentStation();
  for(const [i,b] of [...$('quick-stations').children].entries())b.setAttribute('aria-pressed',String(i===current));
  for(const [i,m] of dots.entries()){m.material.color.set(i===current?0xff7a00:0x23ca7b);m.userData.active=i===current;}
  $('quick-station-prev').disabled=current<=0;$('quick-station-next').disabled=current<0||current>=list.length-1;
  $('quick-station-label').textContent=layeredPin(state.ref)&&current>=0?`Lớp ${pinLayers(state.ref).length-current} · ${depth.toFixed(1)} mm`:list.length>1?(current>=0?`${current+1}/${list.length} · cách đầu ${depth.toFixed(1)} mm`:`tự chỉnh · ${depth.toFixed(1)} mm`):'';
 }
 function describe(){
  if(!state)return;const ref=state.ref,travel=ref.maxDepth??ref.depth??0,text=[describeReference(ref,travel)];
  if(slides()){if(state.occupied)text.push(`đã có ${state.occupied} chi tiết trên trục`);if(state.stations?.length)text.push(`${state.stations.length} vị trí trống`);}
  $('quick-structure').textContent=text.join(' · ');$('quick-structure').hidden=false;
 }
 function setStep(n){for(const li of panel.querySelectorAll('.quick-steps li'))if(Number(li.dataset.step)===n)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');}
 function blockAttachment(reason){
  pending=null;
  $('quick-apply').disabled=$('quick-apply-next').disabled=true;
  $('quick-error').textContent=reason;
  $('quick-error').hidden=false;
  $('quick-connection-feedback').textContent='';
  api.status('Chưa thể gắn: '+reason);
 }
 function update(){targetMarker.clearSecondary();if(!state?.choice||!ghost||state.loading)return;const fixed=api.project().parts.find(p=>p.id===state.fixedId);if(!fixed)return close();$('quick-mount').value=String(state.index);$('quick-angle').value=String(state.twist);const movingRef=state.matches[state.index],limit=insertionLimit(movingRef,state.ref),rawDepth=Number($('quick-depth').value);$('quick-error').hidden=true;
  $('quick-description').textContent=[state.choice.name,state.choice.id,movingRef.id,state.twist+'°'].join(' · ');
  $('quick-connection-feedback').textContent='';
  if(!$('quick-depth').value||!Number.isFinite(rawDepth)||rawDepth<0)return blockAttachment('Nhập độ sâu hợp lệ theo mm.');
  if(rawDepth===0&&[movingRef,state.ref].some(r=>r.id==='idler-drive-tip'))return blockAttachment('Đầu chốt xanh chưa vào lỗ. Tăng độ sâu lên trên 0 mm.');
  const depth=Math.max(0,Math.min(limit,rawDepth));$('quick-depth').min='0';$('quick-depth').max=String(limit);$('quick-depth').value=String(depth);const base={sku:state.choice.id,position:[0,0,0],rotation:[0,0,0]};pending=matingPose(base,movingRef,fixed,state.ref,{depth,twist:state.twist,references:allRefs});api.transform(ghost,pending);const contactPart={...base,...pending,id:'quick-preview'};if(state.reachable!=null&&depth>state.reachable+.05){
   return blockAttachment('Chi tiết khác chặn đường lắp. Chọn đầu trục còn lại hoặc tháo chi tiết chặn.');
  }
  const fit=api.checkSnap?.([...api.project().parts,contactPart],[contactPart.id],{extraObjects:new Map([[contactPart.id,ghost]])});
  if(fit&&!fit.ok){
   const obstacle=api.project().parts.find(p=>p.id===fit.issues?.[0]?.b);
   return blockAttachment(obstacle
    ? 'Bị cấn với '+(obstacle.label||obstacle.sku)+' ('+obstacle.sku+'). Đổi mặt lắp hoặc giảm độ sâu.'
    : 'Chưa tải xong hình học CAD. Hãy chọn lại chi tiết.');
  }
  const contacts=seatedConnections([contactPart,...api.project().parts],references).filter(c=>c.part===contactPart.id||c.target===contactPart.id);
 const fixedIds=new Set(contacts.map(c=>c.part===fixed.id?c.sourceRef:c.target===fixed.id?c.targetRef:null));
 targetMarker.showContacts(fixed,(references[fixed.sku]||[]).filter(r=>fixedIds.has(r.id)));
 $('quick-connection-feedback').textContent=contacts.length?`${new Set(contacts.map(c=>c.target+':'+c.targetRef)).size} chốt / đầu trục khớp theo CAD · độ sâu ${depth.toFixed(2)} mm`:'Chưa thấy độ ăn khớp; kiểm tra độ sâu và hướng lắp.';$('quick-apply').disabled=false;$('quick-apply-next').disabled=false;$('quick-description').textContent=`${state.choice.name||state.choice.id} · ${state.choice.id} · ${movingRef.kind==='hole'?'lỗ':'đầu'} ${movingRef.id} · ${state.twist}°`;showStation(depth);setStep(3);api.status('Bản xem trước. Bấm "Gắn vào đây" để giữ chi tiết; × hoặc Esc để hủy.');}
 $('quick-move').onclick=()=>{if(!ghost||!state||state.loading)return;state.moving=true;api.controls.setMode('translate');api.controls.attach(ghost);$('quick-move').setAttribute('aria-pressed','true');if(!pending&&!$('quick-error').hidden)api.status('Chưa thể gắn: '+$('quick-error').textContent);};
 $('quick-search').oninput=renderChoices;$('quick-depth').onchange=update;$('quick-mount').onchange=()=>{state.index=Number($('quick-mount').value);$('quick-depth').value=recommendedInsertionDepth(state.matches[state.index],state.ref,state.choice.id,state.fixedSku).toFixed(2);$('quick-error').hidden=true;computeStations(true);update();};$('quick-angle').onchange=()=>{if(!state?.choice)return;const angle=Number($('quick-angle').value);if(!Number.isFinite(angle)){update();return;}state.twist=((angle%360)+360)%360;update();};$('quick-turn').onclick=()=>{state.twist=(state.twist+90)%360;update();};$('quick-end').onclick=()=>{state.index=(state.index+1)%state.matches.length;$('quick-depth').value=recommendedInsertionDepth(state.matches[state.index],state.ref,state.choice.id,state.fixedSku).toFixed(2);computeStations(true);update();};$('quick-station-prev').onclick=()=>setStation(Math.max(0,currentStation()-1));$('quick-station-next').onclick=()=>setStation(currentStation()+1);$('quick-apply-next').onclick=()=>{attachNext=true;$('quick-apply').click();};$('quick-close').onclick=close;
 $('quick-apply').onclick=async()=>{const next=attachNext;attachNext=false;if(!state||!pending||api.busy())return;if(api.project().parts.length>=250){api.status('Maximum 250 parts.');return;}const id=crypto.randomUUID(),ref=state.matches[state.index],fixed=api.project().parts.find(p=>p.id===state.fixedId),part={id,...(fixed?.groupId?{groupId:fixed.groupId}:{}),sku:state.choice.id,label:state.choice.name,kind:state.choice.kind,...structuredClone(pending),mate:{target:state.fixedId,sourceRef:ref.id,targetRef:state.ref.id,depth:Number($('quick-depth').value),twist:state.twist,flip:false}};let additions;try{additions=api.withElectronics(api.project().parts,part,api.catalog);api.assertAdditions?.(additions);}catch(error){api.status(error.message);return;}const retry={selection:state.selection,fixedId:state.fixedId,ref:state.ref,choice:state.choice,index:state.index,depth:Number($('quick-depth').value),twist:state.twist};api.checkpoint();api.project().parts.push(...additions);close({restore:false,quiet:true});await api.show();api.select(id);const kept=await api.save();api.warnings();if(kept&&next&&api.project().parts.some(p=>p.id===retry.fixedId)){let endpoint=retry.ref;
  if(endpoint.kind==='pin'&&!endpoint.profile){
   const used=occupiedAssemblyReferences(assemblyMatingContext(api.project().parts,allRefs));
   const free=r=>!used.has(fixed.id+'|'+r.id);
   if(!free(endpoint)){
    endpoint=references[fixed.sku].find(r=>r.kind==='pin'&&!r.profile&&!r.internalFace&&free(r)&&new THREE.Vector3(...r.normal).dot(new THREE.Vector3(...retry.ref.normal))<-.999);
    if(!endpoint){api.status('Đã gắn xong. Chốt hoặc trụ này đã đầy.');return;}
   }
  }
  open(endpoint,retry.fixedId);await choose(retry.choice);
  if(state)api.status(endpoint!==retry.ref?'Đã chuyển sang đầu còn trống. Kiểm tra trước khi gắn.':layeredPin(endpoint)?'Đã gắn. Kiểm tra lớp tiếp theo trên chốt.':state.stations?.length?'Đã gắn. Chọn vị trí tiếp theo trên trục rồi bấm Gắn.':'Đã gắn. Chọn chi tiết tiếp theo cho điểm này.');}else if(kept)api.status('Đã gắn chi tiết vào điểm đã chọn. Ctrl+Z để hoàn tác.');else{const reason=document.getElementById('status').textContent;if(api.project().parts.some(p=>p.id===retry.fixedId)){if(retry.selection&&api.restoreSelection)api.restoreSelection(retry.selection);else api.select(retry.fixedId);open(retry.ref,retry.fixedId);await choose(retry.choice);if(state){state.index=retry.index;state.twist=retry.twist;$('quick-depth').value=String(retry.depth);update();$('quick-error').textContent=reason+' Thử lỗ gắn khác hoặc xoay chi tiết.';$('quick-error').hidden=false;api.status(reason);}}}};
 const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();let down;
 api.canvas.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];});
 api.canvas.addEventListener('pointerup',e=>{if(state||api.busy()||api.connectActive()||!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return;const rect=api.canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);ray.setFromCamera(pointer,api.camera);const hit=nearestScreenMarker(points,api.camera,rect.width,rect.height,e.clientX-rect.left,e.clientY-rect.top);if(hit){e.stopImmediatePropagation();open(hit.userData.ref,hit.userData.partId,{depth:hit.userData.depth});}},true);
 api.canvas.addEventListener('pointerup',e=>{if(!state||!dots.length||!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return;const rect=api.canvas.getBoundingClientRect();const hit=nearestScreenMarker(dots,api.camera,rect.width,rect.height,e.clientX-rect.left,e.clientY-rect.top);if(hit){e.stopImmediatePropagation();setStation(hit.userData.station);}},true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&state){e.preventDefault();e.stopImmediatePropagation();close();document.getElementById('viewport').focus({preventScroll:true});}},true);
 for(const id of ['objects','guide-steps','guide-return','new','open','save','export','guide-export','move','rotate','connect','duplicate','delete','undo','redo'])if($(id))$(id).addEventListener('click',close,true);
 function settlePreview(){targetMarker.clearSecondary();if(!state||!ghost)return;const fixed=api.project().parts.find(p=>p.id===state.fixedId);const part={sku:state.choice.id,id:'quick-preview',position:ghost.position.toArray().map(v=>v*1000),rotation:[ghost.rotation.x,ghost.rotation.y,ghost.rotation.z].map(THREE.MathUtils.radToDeg)};const match=nearestMate(part,[fixed],references);if(!match)return blockAttachment('Chưa khớp lỗ và chốt. Đưa hai tâm về cùng trục trong phạm vi 8 mm hoặc đổi đầu lắp.');state.ref=match.targetRef;targetMarker.show(fixed,state.ref);state.matches=compatible(state.choice);state.index=state.matches.findIndex(r=>r.id===match.sourceRef.id);$('quick-mount').replaceChildren();for(const [i,r] of state.matches.entries()){const option=document.createElement('option');option.value=String(i);option.textContent=`${r.kind==='hole'?'Lỗ gắn':'Đầu chốt'} ${r.id}`+(r.label?` · ${r.label}`:'');$('quick-mount').append(option);}$('quick-depth').value=String(match.depth);$('quick-error').hidden=true;update();}
 let surfaceDrag=null;
 api.canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||!ghost||!state||state.loading)return;
  const rect=api.canvas.getBoundingClientRect(),p=new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
  api.controls.pointerHover(p);if(api.controls.axis!==null)return;
  const ray=new THREE.Raycaster();ray.setFromCamera(p,api.camera);const hit=ray.intersectObject(ghost,true).find(h=>h.object.isMesh);if(!hit)return;
  e.preventDefault();e.stopImmediatePropagation();surfaceDrag={pointer:e.pointerId,point:hit.point.clone(),position:ghost.position.clone(),plane:new THREE.Plane().setFromNormalAndCoplanarPoint(api.camera.getWorldDirection(new THREE.Vector3()),hit.point)};
  if(api.orbit)api.orbit.enabled=false;api.canvas.setPointerCapture(e.pointerId);
 },true);
 api.canvas.addEventListener('pointermove',e=>{
  if(!surfaceDrag||e.pointerId!==surfaceDrag.pointer||!ghost)return;e.stopImmediatePropagation();const rect=api.canvas.getBoundingClientRect(),ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),api.camera);
  const point=ray.ray.intersectPlane(surfaceDrag.plane,new THREE.Vector3());if(!point)return;targetMarker.clearSecondary();ghost.position.copy(surfaceDrag.position).add(point.sub(surfaceDrag.point));blockAttachment('Thả chi tiết gần điểm gắn để căn khớp.');
 },true);
 api.canvas.addEventListener('pointerup',e=>{if(!surfaceDrag||e.pointerId!==surfaceDrag.pointer)return;e.stopImmediatePropagation();surfaceDrag=null;if(api.orbit)api.orbit.enabled=true;settlePreview();},true);
 api.canvas.addEventListener('pointercancel',()=>{surfaceDrag=null;if(api.orbit)api.orbit.enabled=true;settlePreview();});
 return {openReference(id,refId){const part=api.project().parts.find(p=>p.id===id),ref=references[part?.sku]?.find(r=>r.id===refId);if(!ref)return false;open(ref,id);return !!state;},openPinAt(id,point){const part=api.project().parts.find(p=>p.id===id);if(!part||api.isLocked?.(id))return false;const pin=(references[part.sku]||[]).filter(r=>r.kind==='pin').map(ref=>({ref,distance:worldReference(part,ref).point.multiplyScalar(.001).distanceTo(point)})).sort((a,b)=>a.distance-b.distance)[0];if(!pin||pin.distance>.007){const along=shaftAt(part,point);if(!along)return false;if(!api.selection?.().has(id))api.select(id);open(along.ref,id,{depth:along.depth});return !!state;}if(!api.selection?.().has(id))api.select(id);open(pin.ref,id);return !!state;},close,active:()=>!!state,handlesTransform:()=>!!ghost&&api.controls.object===ghost,previewChanged(){targetMarker.clearSecondary();if(!state||!ghost)return;pending=null;$('quick-apply').disabled=true;},settlePreview: settlePreview,update(){sync();targetMarker.update();for(const dot of dots){dot.visible=!!screenPoint(dot.position,api.camera,api.canvas.clientWidth,api.canvas.clientHeight);dot.scale.setScalar(markerWorldSize(dot.position,api.camera,api.canvas.clientHeight,dot.userData.active?15:11)/.0026);}const hitTargets=[],width=api.canvas.clientWidth,height=api.canvas.clientHeight;for(const point of points){const direction=api.camera.position.clone().sub(point.position).normalize();const facing=point.userData.normal.dot(direction)>.02;point.visible=true;point.material.opacity=facing?.95:.32;point.userData.button.dataset.facing=facing?'front':'back';const projected=point.position.clone().project(api.camera);const button=point.userData.button;button.hidden=!point.visible||!screenPoint(point.position,api.camera,width,height);button.style.left=((projected.x+1)/2*width)+'px';button.style.top=((-projected.y+1)/2*height)+'px';if(!button.hidden)hitTargets.push({distance:api.camera.position.distanceToSquared(point.position),x:(projected.x+1)/2*width,y:(1-projected.y)/2*height,button});point.scale.setScalar(markerWorldSize(point.position,api.camera,height,17));}hitTargets.sort((a,b)=>Number(!!b.button.dataset.exposedPin)-Number(!!a.button.dataset.exposedPin)||a.distance-b.distance);clipQuickPointTargets(hitTargets);}};
}
