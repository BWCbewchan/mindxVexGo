import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try {
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/picker.js',async route=>{
  const response=await route.fetch();
  await route.fulfill({response,body:(await response.text()).replace('group.refreshEye?.();','group.refreshEye?.();if(group.field?.id===new URLSearchParams(location.search).get("challenge"))window.testRobot=group;')});
 });
 for(const [id,key] of Object.entries({
  'mx-vr-grid':'go-code-base-2-0','single-motor-lesson-1':'go-shuttle-sensors','motor-eye-bumper':'go-shuttle-sensors',
  'two-motor-magnet-lesson-3a':'go-eye-led',
  'mx-disc-sort':'go-super-code-base-2-0','training-sensor-eye-1':'go-code-base-2-0-eye-forward'
 })){
  await page.goto('http://localhost:3100/blocky/index.html?challenge='+id,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(id=>window.testRobot?.field?.id===id,id,{timeout:45000});
  const data=await page.evaluate(()=>{
   const g=window.testRobot;
   return [g.children.filter(n=>n.visible&&n.name.startsWith('go-')).map(n=>n.name),g.getObjectByName('RoverVisuals').visible,g.singleDrive,g.cadOptics.length,!!g.cadPole];
  });
  console.log(id,data,await page.evaluate(()=>[testRobot.field.model,mxFieldBody(testRobot.field),mxDiscFields.maps.find(m=>m.id===testRobot.field.id)?.model]));
  assert.deepEqual(data,[[key],false,key==='go-shuttle-sensors',key==='go-code-base-2-0'?0:1,id==='mx-disc-sort']);
 }
 const maps=JSON.parse(fs.readFileSync('app/challenges/maps.json'));
 const keys=await page.evaluate(maps=>maps.map(m=>window.mxFieldBody(window.mxDiscFields.maps.find(f=>f.id===m.id)||m)),maps);
 for(const k of keys)assert.ok(k.startsWith('go-')&&fs.existsSync('public/robot-models/'+k+'.glb'),k);
 assert.deepEqual(errors,[]);
 console.log('PASS',keys.length);
}finally{await browser.close()}
