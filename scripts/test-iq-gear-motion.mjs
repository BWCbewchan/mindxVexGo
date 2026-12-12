import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reachableDepth} from '../public/assembly/axis-stations.js';
globalThis.location={href:'http://localhost/assembly/iq/editor.html'};
const {driveStack,rotatedDrive}=await import('../public/assembly/drive-preview.js');
const refs=JSON.parse(readFileSync('public/assembly/iq/connectors.json')).parts;
const part=(id,sku,x)=>({id,sku,position:[x,0,0],rotation:[0,0,0]});
const motor=part('motor','228-2560',9.525);
motor.rotation=[90,0,0];
const shaft=part('shaft','228-2500-2234',0);
const small=part('small','228-2500-213',0);
const large=part('large','228-2500-214',25.4);
const parts=[motor,shaft,small,large];
const links=[
 {part:'shaft',target:'motor',sourceRef:'square-pin-walls-2',targetRef:'motor-output'},
 {part:'shaft',target:'small',sourceRef:'square-pin-walls-1',targetRef:refs[small.sku].find(r=>r.profile).id}
];
const stack=driveStack(parts,links,refs,'large');
assert.equal(stack.motion.get('large').ratio,-1/3);
const moved=rotatedDrive(parts,stack,90);
assert.ok(Math.abs(moved[3].rotation[1]+30)<.001);
assert.deepEqual(moved[3].position,large.position);
for(const position of [[25.9,0,0],[25.4,7,0]]){
 large.position=position;
 assert.equal(driveStack(parts,links,refs,'large'),null);
}
assert.equal(reachableDepth(4.55,30,[0,4.55],[[12,18],[20,24]]),12);
assert.equal(reachableDepth(4.55,30,[0,4.55],[[0,6]]),0);
assert.equal(reachableDepth(4.55,30,[0,4.55],[]),30);
console.log('PASS gear spacing, ratio, rotation, offsets and shaft obstructions');
