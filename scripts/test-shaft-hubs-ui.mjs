import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

const base=process.env.BASE_URL||'http://localhost:3100';
const fixture={version:1,platform:'vexiq',title:'Shaft stations',parts:[
 {id:'shaft',sku:'228-2500-261',label:'Shaft',position:[0,80,0],rotation:[0,0,0]}
],groups:[],steps:[]};
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1600,height:1050}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.addInitScript(project=>localStorage.setItem('mindx-assembly-project-v1:vexiq:stations',JSON.stringify(project)),fixture);
 await page.goto(base+'/assembly/iq/editor.html?platform=vexiq&project=stations');await page.waitForFunction(()=>window.mindxAssembly);
 const parts=()=>page.evaluate(async()=>(await window.mindxAssembly.execute('getState')).result.project.parts);
 await page.waitForFunction(()=>window.mindxAssembly.execute('getState').then(r=>!r.result.busy));
 await page.locator('#inspector-tab-1').click();await page.locator('[data-part-id="shaft"] .part-layer-select').click();await page.locator('#fit').click();

 await page.locator('.quick-point-hit[data-part-id="shaft"]').first().dispatchEvent('click');
 for(const sku of ['228-2500-213','iq-200mm-travel-wheel','228-2536','228-2500-1384']){
  await page.locator('#quick-search').fill(sku);
  await page.locator('#quick-options button').first().click();
  await page.waitForFunction(s=>document.querySelector('#quick-description').textContent.includes(s),sku,{timeout:8000});
  const label=await page.locator('#quick-mount option:checked').textContent();
  const depth=Number(await page.locator('#quick-depth').inputValue());
  console.log(sku,label,depth);
  assert.match(label,sku.endsWith('1384')?/Lỗ gắn (8|11)\b/:/square/);
  assert(depth>0);
  assert(await page.locator('#quick-apply').isEnabled());
 }
 const selectHub=async sku=>{
  await page.locator('#quick-search').fill(sku);
  await page.locator('#quick-options button').first().click();
  await page.waitForFunction(s=>document.querySelector('#quick-description').textContent.includes(s),sku,{timeout:9000});
 };
 await selectHub('228-2500-213');
 await page.locator('#quick-stations button').nth(9).click();
 const gearDepth=Number(await page.locator('#quick-depth').inputValue());
 await page.locator('#quick-apply-next').click();
 await page.waitForFunction(()=>window.mindxAssembly.execute('getState').then(r=>r.result.project.parts.length===2));
 await page.locator('#quick-stations button').first().waitFor();
 await selectHub('iq-200mm-travel-wheel');
 const remaining=await page.locator('#quick-stations button').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.depth)));
 console.log('gear',gearDepth,'free',remaining);
 assert(remaining.length>0&&remaining.every(d=>d<gearDepth-4.5));
 await page.locator('#quick-stations button').last().click();
 assert(await page.locator('#quick-apply').isEnabled(),await page.locator('#quick-error').textContent());
 await page.locator('#quick-apply').click({timeout:6000});
 await page.waitForFunction(()=>window.mindxAssembly.execute('getState').then(r=>r.result.project.parts.length===3));
 const built=await parts();
 for(const part of built.filter(x=>x.id!=='shaft')){
  assert.equal(part.mate.target,'shaft');
  assert.match(part.mate.sourceRef,/square/);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
