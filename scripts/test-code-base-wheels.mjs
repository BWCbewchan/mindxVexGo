import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {seatedConnections} from '../public/assembly/assembly-review.js';
import {Euler,Vector3} from 'three';
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const refs=read('public/assembly/connectors.json').parts;
for(const {slug,parts:count} of read('public/robot-models/code-base.json')){
 const {parts}=read('public/library/reference/'+slug+'.json');
 assert.equal(parts.length,count);
 if(slug==='go-code-base-2-0') assert.equal(count,60);
 const byId=Object.fromEntries(parts.map(p=>[p.id,p]));
 const contacts=seatedConnections(parts,refs);
 for(const post of parts.filter(p=>p.id.startsWith('hub-post-'))){
   for(const target of ['wheel-front','pulley']){
     const contact=contacts.find(c=>c.part===target&&c.target===post.id);
     assert.ok(contact && Math.abs(contact.depth-2.2)<.001);
     if(target==='wheel-front')assert.equal(contact.sourceRef,post.mate.targetRef);
   }
 }
 assert.equal(parts.filter(p=>p.id.startsWith('hub-post-')).length,4);
 assert.equal(parts.filter(p=>p.id.startsWith('collar-') && p.sku==='228-2500-143').length,4);
 for(const [side,sign] of [['L',1],['R',-1]]){
   const wheel=byId['wheel-'+side],shaft=byId['shaft-'+side],collar=byId['collar-'+side];
   const axis=new Vector3(0,1,0).applyEuler(new Euler(...wheel.rotation.map(x=>x*Math.PI/180)));
   assert.ok(axis.x*sign>.999);
   assert.deepEqual(wheel.position.slice(1).map(n=>n.toFixed(4)),shaft.position.slice(1).map(n=>n.toFixed(4)));
   assert.deepEqual(collar.position.slice(1).map(n=>n.toFixed(4)),shaft.position.slice(1).map(n=>n.toFixed(4)));
   const delta=(wheel.position[0]-shaft.position[0])*sign;
   assert.ok(Math.abs(delta-12.7)<.001);
   assert.ok(Math.abs((collar.position[0]-wheel.position[0])*sign-6.35)<.001);
   assert.ok(delta+6.35+3.175<27.686);
 }
 console.log('OK',slug);
}
