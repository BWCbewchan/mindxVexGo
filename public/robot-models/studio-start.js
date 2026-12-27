(()=>{
 const p=new URLSearchParams(location.search),platform=p.get('platform');
 try{
  if(['vexiq','vexgo'].includes(platform))localStorage.setItem('robocode.vexKit',platform==='vexiq'?'iq':'go');
 }catch{}
 if(!p.has('project')&&!p.has('source'))return;
 const start=async()=>{
  try{
   if(platform!=='vexgo')throw Error();
   const store=await import('/assembly/project-store.js');
   const project=p.get('source')==='legacy'?JSON.parse(localStorage.getItem('mindx-vexgo-assembly-v1')):store.loadProject(platform,p.get('project'));
   if(!project?.parts)throw Error();
   const transfer=new DataTransfer();
   transfer.items.add(new File([JSON.stringify(project)],'Assembly.json',{type:'application/json'}));
   const dialog=document.querySelector('.mx-picker');
   const input=dialog.querySelector('input');
   input.files=transfer.files;
   input.dispatchEvent(new Event('change'));
  }catch{
   document.querySelector('.mx-picker [role=status]').textContent='Chưa thể nạp xe này. Chọn một mẫu có sẵn hoặc mở JSON VEX GO tương thích.';
  }
 };
 const observer=new MutationObserver(()=>{
  const robot=document.querySelector('details.robot-menu > summary');
  if(!robot||!document.querySelector('.simulator-canvas canvas'))return;
  observer.disconnect();
  robot.click();
  start();
 });
 observer.observe(document.documentElement,{childList:true,subtree:true});
})();
window.mxProgress=(id,status)=>{
 if(!id)return;
 try{
  const key='mx.challenge.'+id;
  if(localStorage.getItem(key)!=='done')localStorage.setItem(key,status);
 }catch{}
};
const mxLesson=new URLSearchParams(location.search).get('challenge');
const mxScope=new URLSearchParams(location.search).get('slideScope');
// Slide drafts use lengths for 200 mm cells under `.slide200.`.
const mxSlideDraft=mxLesson&&mxScope&&/^[a-z0-9_=:-]{1,240}$/i.test(mxScope);
window.mxDraftKey=key=>{
 const base=mxLesson?key+'.exercise.'+mxLesson:key;
 return mxSlideDraft?base+'.slide200.'+mxScope:base;
};
// Carry drafts over from the old scale once and leave the originals in place.
if(mxSlideDraft)try{
 const old='.exercise.'+mxLesson+'.slide.'+mxScope;
 for(const key of Object.keys(localStorage).filter(k=>k.endsWith(old))){
  const next=window.mxDraftKey(key.slice(0,-old.length));
  if(localStorage.getItem(next)!==null)continue;
  const raw=localStorage.getItem(key),data=JSON.parse(raw);
  localStorage.setItem(next,Array.isArray(data)?JSON.stringify(data.map(d=>typeof d?.json==='string'?{...d,json:window.mxField.convert(d.json,mxLesson)}:d)):window.mxField.convert(raw,mxLesson));
 }
}catch(e){console.warn('Không chuyển được bản nháp cũ:',e)}

window.mxClassInitial=()=>{
 if(!mxScope||window.parent===window)return null;
 try{
   const seed=window.parent.frameElement?.dataset.starter;
   if(!seed||seed.length>200000)return null;
   const state=JSON.parse(seed);
   return Array.isArray(state?.blocks?.blocks)?window.mxField.convert(seed,mxLesson):null;
 }catch{return null}
};
