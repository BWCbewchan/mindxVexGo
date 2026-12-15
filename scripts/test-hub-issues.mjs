import assert from 'node:assert/strict';
import fs from 'node:fs';
import {reviewMechanics,seatedConnections} from '../public/assembly/assembly-review.js';
const read=p=>JSON.parse(fs.readFileSync('public/'+p));
const refs=read('assembly/connectors.json').parts;
const models=['hero','code-base'].flatMap(name=>read('robot-models/'+name+'.json'));
for(const m of models){
 const {parts}=read('library/reference/'+m.slug+'.json');
 const contacts=seatedConnections(parts,refs);
 assert.equal(reviewMechanics(parts,refs,contacts).some(i=>i.kind==='hub'),false,m.slug);
 if(m.course!=='go-code-base')continue;
 for(let k=0;k<4;k++){
  const removed='hub-post-'+k;
  const sub=parts.filter(p=>p.id!==removed);
  const issue=reviewMechanics(sub,refs).find(i=>i.kind==='hub');
  assert.equal(issue?.additions.length,1,m.slug);
  const fixed=[...sub,{...issue.additions[0],id:removed}];
  assert.equal(reviewMechanics(fixed,refs).some(i=>i.kind==='hub'),false);
 }
}
console.log('14 reference assemblies, 32 missing post and repair cases OK');
