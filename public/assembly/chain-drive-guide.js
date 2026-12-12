import {guidePartPriority} from './guide-priority.js';
import {chainDriveGroups} from './chain-route.js';
import {seatedConnections,jointMetrics} from './assembly-review.js';
// A closed drive chain is wrapped after its sprockets are prepared. It is not
// modeled as a rigid pin insertion or dozens of unsupported floating links.
export function generateChainDriveGuide(parts,options,generate){
 const drives=chainDriveGroups(parts);if(!drives.length)return null;const chainIds=new Set(drives.flatMap(d=>d.ids)),core=parts.filter(p=>!chainIds.has(p.id));let base=generate(core,options);
 if(!base.ready&&options.groupPhases)return base;
 if(!base.ready){
  if(!base.blockers.some(b=>/separate mechanical|separate .*assembl/.test(b)))return base;
  const byId=new Map(core.map(p=>[p.id,p])),refs=options.references||{},edges=seatedConnections(core,refs),links=new Map(core.map(p=>[p.id,new Set()]));for(const p of core){const t=byId.get(p.mate?.target),a=refs[p.sku]?.find(r=>r.id===p.mate?.sourceRef),b=refs[t?.sku]?.find(r=>r.id===p.mate?.targetRef);if(t&&jointMetrics(p,t,a,b).valid)edges.push({part:p.id,target:t.id});}for(const c of edges){links.get(c.part)?.add(c.target);links.get(c.target)?.add(c.part);}const seen=new Set(),components=[],owner=new Map();for(const p of core){if(seen.has(p.id))continue;const ids=[p.id];seen.add(p.id);for(const id of ids)for(const next of links.get(id))if(!seen.has(next)){seen.add(next);ids.push(next);}const index=components.length;components.push(ids);ids.forEach(id=>owner.set(id,index));}
  const parents=components.map((_,i)=>i),find=i=>parents[i]===i?i:parents[i]=find(parents[i]);for(const d of drives)for(const gear of d.gears.slice(1))parents[find(owner.get(gear))]=find(owner.get(d.gears[0]));const mechanical=components.map((ids,i)=>({ids,i})).filter(c=>c.ids.some(id=>!options.isElectronic?.(byId.get(id).sku)));if(new Set(mechanical.map(c=>find(c.i))).size>1)return base;
  const steps=[],included=new Set(),notes=[];for(const ids of components){const subset=ids.map(id=>byId.get(id)),component=generate(subset,options);if(!component.ready){if(subset.every(p=>options.isElectronic?.(p.sku))){subset.forEach(p=>included.add(p.id));steps.push({title:'Chuẩn bị thiết bị điện tử',note:'Gắn thiết bị vào khung theo mô hình.',added:subset.map(p=>({id:p.id,sku:p.sku,name:options.nameFor(p)})),requires:[],parts:core.filter(p=>included.has(p.id)),joint:null,type:'electronics'});continue;}return base;}notes.push(...component.notes);for(const s of component.steps){s.added.forEach(p=>included.add(p.id));steps.push({...s,parts:core.filter(p=>included.has(p.id)).map(p=>structuredClone(p))});}}
  base={ready:true,steps,notes,blockers:[]};
 }
 const byId=new Map(parts.map(p=>[p.id,p])),wraps=new Map();
 const installedAt=new Map(base.steps.flatMap((step,i)=>step.added.map(part=>[part.id,i])));
 for(const drive of drives){
  const chain=new Set(drive.ids);
  // Keep a checked insertion ahead of the chain when its sweep crosses a link.
  const blockers=base.steps.flatMap((step,i)=>step.insertion?.blockedBy?.some(id=>chain.has(id))?[i]:[]);
  let next=Math.max(...drive.gears.map(id=>installedAt.get(id)??base.steps.length-1),...blockers)+1;
  while(next<base.steps.length){
   const step=base.steps[next],part=byId.get(step.joint?.part||step.added[0]?.id);
   if(!part||guidePartPriority(part,options.nameFor(part))>2)break;
   next++;
  }
  const added=drive.ids.map(id=>byId.get(id));
  const step={
   title:'Quấn xích nối '+drive.gears.map(id=>options.nameFor(byId.get(id))).join(' ↔ '),
   note:'Chuẩn bị '+added.length+' mắt xích, quấn quanh hai nhông theo hình rồi bấm hai đầu xích lại. Kiểm tra độ chùng và quay nhông bằng tay để kiểm tra xích chạy đều.',
   added:added.map(p=>({id:p.id,sku:p.sku,name:options.nameFor(p)})),requires:drive.gears,joint:null,type:'chain-drive',view:'auto'
  };
  if(base.groupPhases){
   // Preparation frames are local to each folder. Wrap only on the assembled frame.
   next=base.steps.length;
   step.groupPhase='join';
   step.groupId=added[0].groupId;
  }
  if(!wraps.has(next))wraps.set(next,[]);
  wraps.get(next).push(step);
 }
 const ordered=base.steps.flatMap((step,i)=>[...(wraps.get(i)||[]),step]);
 ordered.push(...(wraps.get(base.steps.length)||[]));
 const full=[...base.steps.at(-1).parts,...parts.filter(p=>chainIds.has(p.id))],included=new Set();
 const steps=ordered.map(step=>{
  if(base.groupPhases&&step.type!=='chain-drive'){
   for(const part of step.parts)included.add(part.id);
   return step;
  }
  step.added.forEach(p=>included.add(p.id));
  return {...step,parts:full.filter(p=>included.has(p.id)).map(p=>structuredClone(p))};
 });
 return {...base,steps};
}
