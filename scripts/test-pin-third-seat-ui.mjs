import assert from 'node:assert/strict';

import {chromium} from '@playwright/test';

const base=process.env.BASE_URL||'http://localhost:3100';
import {readFileSync} from 'node:fs';
const fixture=JSON.parse(readFileSync(process.argv[2]));
const plate=fixture.parts.find(p=>p.sku==='228-2500-040');
const pin=fixture.parts.find(p=>p.sku==='228-2500-062');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1600,height:1050}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(9000);try{
 await page.addInitScript(project=>localStorage.setItem('mindx-assembly-project-v1:vexiq:stations',JSON.stringify(project)),fixture);
 await page.goto(base+'/assembly/iq/editor.html?platform=vexiq&project=stations');await page.waitForFunction(()=>window.mindxAssembly);
 const parts=()=>page.evaluate(async()=>(await window.mindxAssembly.execute('getState')).result.project.parts);
 await page.waitForFunction(()=>window.mindxAssembly.execute('getState').then(r=>!r.result.busy));

 await page.locator('#inspector-tab-1').click();
 const short=fixture.parts.find(p=>p.sku==='228-2500-061');
 await page.locator('[data-part-id="'+short.id+'"] .part-layer-select').click();
 const visited=new Set();
 for(let i=0;i<3;i++){
  const before=(await parts()).find(p=>p.id===short.id).mate;
  visited.add(before.sourceRef+'|'+before.depth);
  await page.getByRole('button',{name:'Đổi khớp',exact:true}).click();
  await page.waitForFunction(async({id,before})=>{
   const result=(await window.mindxAssembly.execute('getState')).result;
   const m=result.project.parts.find(p=>p.id===id).mate;
   return !result.busy&&m&&(m.sourceRef!==before.sourceRef||m.depth!==before.depth);
  },{id:short.id,before});
 }
 console.log([...visited]);assert.equal(visited.size,3);
 await page.locator('[data-part-id="'+plate.id+'"] .part-layer-select').click();
 await page.locator('#fit').click();
 const tips=page.locator('.quick-point-hit[data-part-id="'+pin.id+'"]');
 await tips.first().waitFor();
 const seats=await tips.evaluateAll(nodes=>nodes.map(b=>[b.dataset.refId,Number(b.dataset.depth)]));
 console.log(seats);
 assert.deepEqual(seats,[['1',4.55],['10',10.9],['10',4.55]]);
 for(const [i,[end,depth]] of seats.entries()){
 await page.waitForFunction(n=>document.querySelectorAll('.quick-point-hit[data-part-id="'+n.id+'"]').length===n.count,{id:pin.id,count:3-i});
 await tips.first().click();
 await page.locator('#quick-search').fill('228-2500-026');
 await page.locator('#quick-options button').first().click();
 await page.locator('#quick-apply:enabled').waitFor();
 console.log(await page.locator('#quick-error').textContent(),await page.locator('#quick-depth').inputValue());
 await page.locator('#quick-apply').click();
 await page.waitForFunction(n=>window.mindxAssembly.execute('getState').then(r=>r.result.project.parts.length===n),5+i);
 const added=(await parts()).at(-1);
 console.log(added.mate);
 assert.equal(added.mate.target,pin.id);
 assert.equal(added.mate.targetRef,end);
 assert.equal(added.mate.depth,depth);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
