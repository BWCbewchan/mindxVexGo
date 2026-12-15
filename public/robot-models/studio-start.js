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
window.mxDraftKey=key=>mxLesson?key+'.exercise.'+mxLesson:key;
