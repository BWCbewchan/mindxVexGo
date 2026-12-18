import assert from 'node:assert/strict';
import {teachingPlan,changeBatches,validBatches} from '../public/assembly/guide-batches.js';

const parts=['beam','pin','pin','pin','pin','pin','gear','wheel','motor','sensor','spacer','spacer']
 .map((kind,i)=>({id:String(i),name:kind,sku:kind,kind}));
const plan={ready:true,steps:[1,5,6,7,8,9,10,12].map((end,i,ends)=>({
 added:parts.slice(ends[i-1]||0,end),parts:parts.slice(0,end)
}))};
const original={ready:true,steps:[{added:parts,parts,title:'Existing planner action'}]};
assert.deepEqual(teachingPlan(original).steps,[{...original.steps[0],scope:0}]);
const auto=teachingPlan(plan);
const ids=steps=>steps.map(s=>s.added.map(p=>p.id));
assert.deepEqual(ids(auto.steps),[['0'],['1','2','3','4'],['5'],['6'],['7'],['8'],['9'],['10','11']]);
function apply(guide,...args){
 const {batches}=changeBatches(guide.steps,...args);
 assert.ok(validBatches(batches));
 const next=teachingPlan(plan,JSON.parse(JSON.stringify(batches)));
 const seen=[];
 for(const s of next.steps){
  seen.push(...s.added.map(p=>p.id));
  assert.deepEqual(s.parts.map(p=>p.id),seen);
 }
 assert.deepEqual([...seen].sort(),parts.map(p=>p.id).sort());
 return next;
}
const split=apply(auto,'split',1,['2','4']);
assert.deepEqual(ids(split.steps).slice(1,3),[['1','3'],['2','4']]);
assert.deepEqual(ids(apply(split,'merge',1,[1,2]).steps)[1],['1','3','2','4']);
assert.throws(()=>apply(split,'move',2,['2','4'],3));
const links=[{part:'0',target:'2',sourceRef:'hole2',targetRef:'tip'},
 {part:'4',target:'0',sourceRef:'tip',targetRef:'hole4'}];
const splitLayout=changeBatches(auto.steps,'split',1,['2','4']).batches;
const rebuilt=teachingPlan(plan,splitLayout,links);
assert.deepEqual(rebuilt.steps[2].pinJoints.map(c=>c.targetRef),['hole2','hole4']);
assert.equal(rebuilt.steps[2].joint.target,'0');
const early=teachingPlan(plan,changeBatches(rebuilt.steps,'reorder',2,[],0).batches,links);
assert.equal(early.steps[0].guideSupport.id,'0');
assert.equal(early.steps[0].parts.length,2);
assert.equal(early.steps[0].pinJoints.length,2);
assert.deepEqual(ids(apply(auto,'merge',0,[0,2,4]).steps)[0],['0','5','7']);
assert.throws(()=>apply(auto,'split',0,['0']));
const separate=teachingPlan({ready:true,steps:parts.slice(0,2).map(p=>({added:[p],parts:[p]}))});
assert.throws(()=>changeBatches(separate.steps,'merge',0,[0,1]));
assert.equal(teachingPlan(plan,[[['unknown']]]).staleBatches,true);
// Group 2 appears twice: individual preparation steps, then one join onto the chassis.
const chassis=Array.from({length:19},(_,i)=>({id:'base'+i}));
const moduleParts=Array.from({length:11},(_,i)=>({id:'part'+i,sku:i===6?'228-2500-084':'228-2500-060'}));
const grouped={ready:true,steps:[
 ...chassis.map((p,i)=>({added:[p],parts:chassis.slice(0,i+1),groupPhase:'prepare',groupId:'base'})),
 ...[1,2,7,8,9,10,11].map((end,i,ends)=>({added:moduleParts.slice(ends[i-1]||0,end),
  parts:moduleParts.slice(0,end),groupPhase:'prepare',groupId:'group2'})),
 {added:moduleParts,parts:[...chassis,...moduleParts],groupPhase:'join',joiningGroup:'Group 2'}
]};
const originalSteps=teachingPlan(grouped).steps;
const edit=changeBatches(originalSteps,'split',21,['part6']);
const restored=teachingPlan(grouped,JSON.parse(JSON.stringify(edit.batches)));
assert.equal(restored.steps.length,originalSteps.length+1);
assert.equal(edit.index,22);
assert.deepEqual(ids(restored.steps.slice(21,23)),[['part2','part3','part4','part5'],['part6']]);
assert.deepEqual(restored.steps.slice(0,21),originalSteps.slice(0,21));
assert.deepEqual(restored.steps.slice(23),originalSteps.slice(22));
assert.equal(restored.staleBatches,false);
console.log('PASS: unchanged automatic plan, split, merge, CAD supports, independent assemblies and cumulative images');
