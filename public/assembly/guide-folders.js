const partIds=s=>s.added.map(p=>p.id);
export function folderSettings(value){
 const strings=a=>Array.isArray(a)&&a.length<=1000&&a.every(x=>typeof x==='string'&&x.length<=512);
 const result={};
 if(strings(value?.groupOrder))result.groupOrder=[...new Set(value.groupOrder)];
 if(Array.isArray(value?.folders))result.folders=value.folders.slice(0,500).filter(f=>
  typeof f?.name==='string'&&typeof f.id==='string'&&strings(f.parts)).map(f=>({
   id:f.id.slice(0,100),name:f.name.slice(0,60),parts:f.parts,join:!!f.join
  }));
 return result;
}

export function folderBlocks(steps,preferences){
 const {folders=[]}=folderSettings(preferences);
 const blocks=[];
 for(const [i,s] of steps.entries()){
  const folder=folders.find(f=>f.join===(s.groupPhase==='join')&&partIds(s).every(id=>f.parts.includes(id)));
  const key=folder?.id||'scope:'+s.scope;
  const last=blocks.at(-1);
  if(last&&last.key===key&&last.scope===s.scope)last.end=i;
  else blocks.push({start:i,end:i,key,scope:s.scope,folder,top:s.guideGroup,
   name:folder?.name||s.groupName||(s.groupPhase==='join'?'Ghép cụm':'Các bước lắp')});
 }
 return blocks;
}

export function folderChange(steps,prefs,action,index,chosen,target){
 const {folders=[]}=folderSettings(prefs);
 const blocks=folderBlocks(steps,prefs);
 const from=blocks.find(b=>b.start===index);
 if(action==='folder'){
  if(chosen.length<2||chosen.some((i,j)=>i!==index+j||steps[i].scope!==steps[index].scope))
   throw Error('Chọn các bước liên tiếp trong cùng một cụm.');
  const parts=chosen.flatMap(i=>partIds(steps[i])),join=steps[index].groupPhase==='join';
  if(folders.some(f=>f.join===join&&f.parts.some(id=>parts.includes(id))))throw Error('Hãy bỏ thư mục cũ trước khi tạo nhóm mới.');
  prefs.folders=[...folders,{id:crypto.randomUUID(),name:target||'Nhóm '+(folders.length+1),parts,join}];
 }else if(action==='unfolder'){
  prefs.folders=folders.filter(f=>f.id!==from.folder.id);
 }else{
  const to=blocks.find(b=>b.start===target);
  if(!from||!to||from===to)throw Error('Chọn nhóm đích khác.');
  if(from.top&&to.top&&from.top!==to.top){
   const order=[...new Set(steps.map(s=>s.guideGroup).filter(Boolean))];
   const at=order.indexOf(to.top);
   order.splice(order.indexOf(from.top),1);
   order.splice(at,0,from.top);
   prefs.groupOrder=order;
   return {group:from.top};
  }
  if(from.scope!==to.scope)throw Error('Không thể đưa bước ghép cụm lên trước phần chuẩn bị.');
  const order=steps.map((_,i)=>i);
  const moved=order.splice(from.start,from.end-from.start+1);
  const pos=index<target?to.end+1-moved.length:to.start;
  order.splice(pos,0,...moved);
  const runs=new Map();
  for(const i of order){
   const s=steps[i];
   if(!runs.has(s.scope))runs.set(s.scope,[]);
   runs.get(s.scope).push(partIds(s));
  }
  prefs.batches=[...runs.values()];
  return {index:pos};
 }
 return {index};
}

export function folderView(root,apply){
 const closed=new Set();
 let dragged=null;
 return (steps,items,prefs)=>{
  root.querySelectorAll('.guide-folder').forEach(h=>h.remove());
  const blocks=folderBlocks(steps,prefs);
  for(const [i,b] of blocks.entries()){
   const header=document.createElement('div');
   header.className='guide-folder';
   const members=items.slice(b.start,b.end+1);
   members[0].before(header);
   const key=(b.top||'')+':'+(b.folder?.id||steps[b.start].added[0].id);
   function button(text,label,click){
    const el=document.createElement('button');el.type='button';el.textContent=text;
    el.title=label;el.setAttribute('aria-label',label);el.onclick=click;header.append(el);return el;
   }
   const toggle=button('',b.name,()=>{
    if(closed.has(key))closed.delete(key);else closed.add(key);
    refresh();
   });
   function refresh(){
    const open=!closed.has(key);
    toggle.setAttribute('aria-expanded',String(open));
    toggle.textContent=(open?'▾ ':'▸ ')+b.name+' ('+members.length+')';
    members.forEach(el=>el.hidden=!open);
   }
   refresh();
   if(b.folder)button('×','Bỏ thư mục, giữ các bước',()=>apply('unfolder',b.start));
   const compatible=other=>other&&(other.scope===b.scope||other.top&&b.top&&other.top!==b.top);
   for(const d of [-1,1]){
    const other=blocks[i+d];
    if(compatible(other))button(d<0?'↑':'↓',d<0?'Đưa nhóm lên':'Đưa nhóm xuống',()=>apply('folderMove',b.start,[],other.start));
   }
   header.draggable=true;
   header.ondragstart=e=>{e.stopPropagation();dragged=b;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',b.name);};
   header.ondragend=()=>{dragged=null;header.classList.remove('drop');};
   header.ondragover=e=>{
    if(!dragged||dragged===b)return;
    e.preventDefault();e.stopPropagation();header.classList.add('drop');
   };
   header.ondragleave=()=>header.classList.remove('drop');
   header.ondrop=e=>{
    if(!dragged)return;
    e.preventDefault();e.stopPropagation();header.classList.remove('drop');
    const source=dragged;dragged=null;
    if(source!==b)apply('folderMove',source.start,[],b.start);
   };
  }
 };
}
