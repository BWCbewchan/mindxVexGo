// Separate cumulative assembly views from independent subassemblies.
const signature=ids=>JSON.stringify([...ids].sort());
const ids=s=>s.added.map(p=>p.id);
export const validBatches=value=>Array.isArray(value)&&value.length<=1000&&value.every(run=>
 Array.isArray(run)&&run.length>0&&run.length<=1000&&run.every(batch=>Array.isArray(batch)&&batch.length>0&&batch.length<=1000&&batch.every(id=>typeof id==='string')));

export function teachingPlan(plan,layouts,contacts=[]){
 if(!plan.ready)return plan;
 const runs=[],saved=new Map();
 // Preparation and the later join can use exactly the same part IDs.
 // Keep all occurrences in guide order, including those in older JSON files.
 if(validBatches(layouts))for(const run of layouts){
  const key=signature(run.flat());
  if(!saved.has(key))saved.set(key,[]);
  saved.get(key).push(run);
 }
 let previous;
 for(const step of plan.steps){
  const before=new Set(step.parts.map(p=>p.id));
  for(const id of ids(step))before.delete(id);
  if(!previous||step.guideGroup!==runs.at(-1).at(-1).guideGroup||!before.size||previous.size!==before.size||[...before].some(id=>!previous.has(id))||
    step.groupPhase==='prepare'&&runs.at(-1).at(-1).groupId!==step.groupId)runs.push([]);
  runs.at(-1).push(step);
  previous=new Set(step.parts.map(p=>p.id));
 }
 const steps=[];
 const counts=new Map();
 const keys=runs.map(run=>signature(run.flatMap(ids)));
 for(const key of keys)counts.set(key,(counts.get(key)||0)+1);
 let stale=0;
 for(const [key,queue] of saved){
  if(queue.length!==counts.get(key)){
   // A changed group tree makes a partial match ambiguous.
   saved.delete(key);
   stale++;
  }
 }
 for(const [scope,run] of runs.entries()){
  const parts=new Map(),entries=new Map(),sources=new Map();
  for(const s of run){
   for(const p of s.parts)parts.set(p.id,p);
   for(const p of s.added){entries.set(p.id,p);sources.set(p.id,s);}
  }
  const custom=saved.get(keys[scope])?.shift();
  if(!custom){
   steps.push(...run.map(step=>({...step,scope})));
   continue;
  }
  const links=new Map();
  function record(c){
   if(!c||!parts.has(c.part)||!parts.has(c.target)||!c.targetRef)return;
   if(!links.has(c.part))links.set(c.part,[]);
   links.get(c.part).push(c);
  }
  const pairs=[...run.flatMap(s=>[s.joint,...(s.pinJoints||[]),...(s.insertion?.contacts||[]),...(s.twinContacts||[])]),
   ...contacts,...[...parts.values()].filter(p=>p.mate).map(p=>({...p.mate,part:p.id}))];
  for(const c of pairs)if(c){
   record(c);
   record({...c,part:c.target,target:c.part,sourceRef:c.targetRef,targetRef:c.sourceRef});
  }
  const built=run[0].parts.filter(p=>!entries.has(p.id));
  for(const batch of custom){
   const source=sources.get(batch[0]),added=batch.map(id=>entries.get(id));
   built.push(...batch.map(id=>parts.get(id)));
   const unchanged=signature(ids(source))===signature(batch);
   const sameView=unchanged&&signature(source.parts.map(p=>p.id))===signature(built.map(p=>p.id));
   if(sameView){steps.push({...source,scope,added,parts:[...built]});continue;}
   const names=new Map();
   for(const p of added)names.set(p.name||p.sku,(names.get(p.name||p.sku)||0)+1);
   const label=[...names].map(([name,n])=>n>1?n+' × '+name:name).join(', ');
   const step={scope,guideGroup:source.guideGroup,parts:[...built],added,groupId:source.groupId,groupName:source.groupName,
    groupPhase:source.groupPhase,type:'assembly',title:(built.length===batch.length?'Chuẩn bị ':'Lắp ')+label,
    note:'Kiểm tra thứ tự và hướng lắp của các linh kiện đã chỉnh.',reviewRequired:true};
   // Resolve every moving part against its own socket, including reverse CAD contacts.
   const prior=new Set(built.slice(0,-batch.length).map(p=>p.id));
   const joints=batch.map(id=>links.get(id)?.find(c=>prior.has(c.target))).filter(Boolean);
   if(!joints.length){
    const future=batch.flatMap(id=>links.get(id)||[]).find(c=>!batch.includes(c.target));
    if(future){
     step.guideSupport=parts.get(future.target);
     for(const id of batch){
      const link=links.get(id)?.find(c=>c.target===future.target);
      if(link)joints.push(link);
     }
    }else{
     const internal=batch.flatMap(id=>links.get(id)||[]).find(c=>batch.includes(c.target));
     if(internal)joints.push(internal);
    }
   }
   if(joints.length){
    step.joint=joints[0];
    if(joints.length>1)step.pinJoints=joints;
    const names=[...new Set(joints.map(c=>entries.get(c.target)?.name||parts.get(c.target)?.label||parts.get(c.target)?.sku))];
    step.note=step.guideSupport?'Hình mờ chỉ vị trí gắn trên '+names.join(', ')+' ở bước sau.':'Gắn vào vị trí đánh dấu trên '+names.join(', ')+'.';
   }else if(prior.size)step.showAssemblyContext=true;
   steps.push(step);
  }
 }
 return {...plan,steps,staleBatches:stale>0,reviewRequired:plan.reviewRequired||steps.some(s=>s.reviewRequired)};
}

export function changeBatches(steps,action,index,chosen=[],target){
 const rows=steps.map(s=>({scope:s.scope,batch:ids(s)})),source=rows[index];
 if(!source)throw Error('Chọn bước cần sửa.');
 const check=row=>{if(row?.scope!==source.scope)throw Error('Chỉ ghép hoặc chuyển trong cùng một trình tự lắp. Các cụm có hình 3D riêng.');};
 let destination=source;
 if(action==='merge'){
  if(chosen.length<2)throw Error('Chọn ít nhất hai bước.');
  chosen.forEach(i=>check(rows[i]));
  source.batch=chosen.flatMap(i=>rows[i].batch);
  for(const i of chosen)if(i!==index)rows[i].batch=[];
 }else if(action==='reorder'){
  check(rows[target]);rows.splice(index,1);rows.splice(target,0,source);
 }else{
  const moved=source.batch.filter(id=>chosen.includes(id));
  if(!moved.length)throw Error('Hãy chọn linh kiện trước.');
  source.batch=source.batch.filter(id=>!chosen.includes(id));
  if(action==='split'){
   if(!source.batch.length)throw Error('Giữ lại ít nhất một linh kiện ở bước gốc.');
   destination={scope:source.scope,batch:moved};rows.splice(index+1,0,destination);
  }else throw Error('Thao tác không hỗ trợ.');
 }
 const remaining=rows.filter(r=>r.batch.length);
 const runs=new Map();
 for(const r of remaining){
  if(!runs.has(r.scope))runs.set(r.scope,[]);
  runs.get(r.scope).push(r.batch);
 }
 return {batches:[...runs.values()],index:remaining.indexOf(destination)};
}
