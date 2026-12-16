import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'msedge',headless:true,args:['--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1500,height:930}});
 await page.goto((process.env.BASE_URL||'http://localhost:3100')+'/assembly/iq/editor.html');
 await page.locator('#parts button').filter({hasText:'0x2 Idler Pin'}).click();
 const tip=page.locator('[data-ref-id="idler-drive-tip"]').first();
 await tip.evaluate(e=>e.click());
 const catalog=JSON.parse(readFileSync('public/assembly/iq/parts.json','utf8'));
 const listed=await page.locator('#quick-options button').allTextContents();
 const refs=JSON.parse(readFileSync('public/assembly/iq/connectors.json','utf8')).parts;
 const candidates=catalog.filter(x=>/gear|wheel/i.test(x.name)||['gear','wheel'].includes(x.kind));
 const tested=[];
 for(const {id,name} of candidates){
  const title=name+' · '+id;
  if(!listed.includes(title)){
   assert(!refs[id]?.some(r=>r.kind==='hole'&&r.profile==='square-drive'&&Math.abs(r.width-3.175)<.1),id);
   console.log('No compatible entry:',id,name);
   continue;
  }
  await page.locator('#quick-options button').filter({hasText:title}).first().evaluate(e=>e.click());
  await page.waitForFunction(id=>document.querySelector('#quick-description').textContent.includes(id)&&!document.querySelector('#quick-apply').disabled,id,{timeout:6000});
  if(id==='228-2500-214'){
   await page.locator('#quick-depth').evaluate(e=>{e.value='0';e.onchange()});
   assert(await page.isDisabled('#quick-apply'));
   assert.match(await page.textContent('#status'),/Chưa thể gắn/);
   await page.locator('#quick-depth').evaluate(e=>{e.value='4.36';e.onchange()});
   assert(await page.isHidden('#quick-error'));
  }
  await page.locator('#quick-apply').click();
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Đã gắn chi tiết'),null,{timeout:6000});
  const data=await page.evaluate(async()=> (await window.mindxAssembly.execute('exportProject',{})).result);
  assert.equal(data.parts.length,2,id);
  assert.equal(data.parts[1].sku,id);
  assert.equal(data.parts[1].mate.targetRef,'idler-drive-tip',id);
  tested.push(id);
  await page.evaluate(async id=>{
   await document.querySelector('#undo').onclick();
   await window.mindxAssembly.execute('select',{ids:[id]});
  },data.parts[0].id);
  await tip.evaluate(e=>e.click());
 }
 assert(tested.length>=48);
 console.log('Attached',tested.length,'of',candidates.length);
}finally{await browser.close()}
