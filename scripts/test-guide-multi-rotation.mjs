import assert from 'node:assert/strict';
import {copyGuideDirection} from '../public/assembly/guide-selection.js';

const steps=['a','b','c','__proto__'].map(id=>({added:[{id}]}));
const camera={direction:[1,0,0],up:[0,1,0],zoom:2};
const frames={detail:{camera:{zoom:1.5},explodeMM:12},assembled:{camera:{zoom:1}}};
const prefs={steps:{b:{page:{frames}}}};
copyGuideDirection(prefs,steps,['a','b','__proto__'],'a','detail',camera);
assert.deepEqual(frames.detail.camera,{...camera,zoom:1.5});
assert.notEqual(frames.detail.camera.direction,camera.direction);
assert.equal(frames.detail.explodeMM,12);
assert.deepEqual(frames.assembled,{camera:{zoom:1}});
assert.equal(prefs.steps.c,undefined);
assert.equal(prefs.steps.a,undefined);
assert.equal(Object.prototype.page,undefined);
assert.equal(prefs.steps.__proto__.page.frames.detail.camera.zoom,1);
console.log('PASS: selected guide frames share orientation and retain individual zoom and layout.');
