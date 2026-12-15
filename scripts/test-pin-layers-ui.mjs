import assert from 'node:assert/strict';

import {chromium} from '@playwright/test';

const base=process.env.BASE_URL||'http://localhost:3100';
const bothEnds=process.env.BOTH_ENDS==='1';
const fixture={version:1,platform:'vexiq',title:'Shaft stations',parts:[
 {id:'shaft',sku:bothEnds?'228-2500-061':'228-2500-087',label:'Shaft',position:[0,80,0],rotation:[0,0,0]}
],groups:[],steps:[]};
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1600,height:1050}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(9000);try{
 await page.addInitScript(project=>localStorage.setItem('mindx-assembly-project-v1:vexiq:stations',JSON.stringify(project)),fixture);
 await page.goto(base+'/assembly/iq/editor.html?platform=vexiq&project=stations');await page.waitForFunction(()=>window.mindxAssembly);
 const parts=()=>page.evaluate(async()=>(await window.mindxAssembly.execute('getState')).result.project.parts);
 await page.waitForFunction(()=>window.mindxAssembly.execute('getState').then(r=>!r.result.busy));
 await page.locator('#inspector-tab-1').click();await page.locator('[data-part-id="shaft"] .part-layer-select').click();await page.locator('#fit').click();

 await page.locator('.quick-point-hit[data-ref-id="8"]').first().dispatchEvent('click');
 await page.locator('#quick-search').fill('228-2500-040');
 await page.locator('#quick-options button').first().click();
 const depths=bothEnds?[10.9,4.55,4.55]:[17.25,10.9,4.55];
 for(const [i,depth] of depths.entries()){
  await page.waitForFunction(n=>document.querySelectorAll('#quick-stations button').length===n,bothEnds?2-i:3-i);
  console.log(await page.locator('#quick-depth').inputValue(),await page.locator('#quick-error').textContent(),await page.locator('#quick-stations').textContent());
  await page.locator('#quick-apply-next:enabled').waitFor();
  assert.equal(Number(await page.locator('#quick-depth').inputValue()),depth);
  await page.locator(i===0?'#quick-apply':'#quick-apply-next').click();
  await page.waitForFunction(n=>window.mindxAssembly.execute('getState').then(r=>r.result.project.parts.length===n),i+2);
  if(i===0){
   const tip=page.locator('.quick-point-hit[data-exposed-pin="true"][data-ref-id="8"]').first();
   await tip.waitFor({state:'visible'});
   assert.equal(await tip.getAttribute('data-part-id'),'shaft');
   await tip.click();
   await page.locator('#quick-search').fill('228-2500-026');
   await page.locator('#quick-options button').first().click();
  }
 }
 await page.locator('.quick-attach').waitFor({state:'hidden'});
 assert.deepEqual(errors,[]);
 console.log('PASS plate + two beams');
}finally{await browser.close();}
