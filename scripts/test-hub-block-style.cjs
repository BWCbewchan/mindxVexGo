const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 try{
 const t=await b.newPage({viewport:{width:1280,height:800}}),s=await b.newPage({viewport:{width:900,height:650},hasTouch:true});
 for(const p of [t,s]){p.setDefaultTimeout(40000);p.on('pageerror',e=>console.log(e.message))}
 await t.goto((process.env.HUB_URL||'http://localhost:3100')+'/brain-hub/index.html');
 await t.waitForFunction(()=>document.querySelector('section iframe.active')?.contentWindow.brainBay?.canvas());
 await t.click('.qr');const url=await t.locator('#pair a').getAttribute('href');
 if(process.env.HUB_URL)assert.equal(new URL(url).origin,process.env.HUB_URL);
 await s.goto(url);
 await s.waitForSelector('iframe[src*="brainBay=student"]',{state:'attached'});
 const f=s.frames().find(f=>f.url().includes('brainBay=student'));
 await f.waitForFunction(()=>window.brainBay?.canvas());
 await t.waitForFunction(()=>document.querySelector('#live iframe')?.inert===false);
 const before=await f.evaluate(()=>brainBay.draft());
 await t.click('#overview-btn');
 const buttons=t.locator('.ov-block-style button');
 assert.match(await buttons.first().innerText(),/4\.68/);
 assert.equal(await buttons.first().getAttribute('aria-pressed'),'true');
 await f.waitForFunction(()=>document.documentElement.classList.contains('go-modern'));
 console.log('PASS new class defaults to GO 4.68 on both screens');
 for(const mode of [true,false,true]){
  await buttons.nth(mode?0:1).click();
  assert.equal(await buttons.nth(mode?0:1).getAttribute('aria-pressed'),'true');
  await f.waitForFunction(v=>document.documentElement.classList.contains('go-modern')===v&&(!v||!!document.querySelector('#go-block-style')?.sheet),mode);
  await t.waitForFunction(v=>document.querySelector('#live iframe').contentDocument.documentElement.classList.contains('go-modern')===v,mode);
  await t.waitForFunction(v=>{const img=document.querySelector('.ov-preview');if(!img)return false;const svg=new DOMParser().parseFromString(decodeURIComponent(img.src.split(',')[1]),'image/svg+xml');return svg.querySelector('.blocklyText')?.style.fill===(v?'rgb(0, 0, 0)':'rgb(255, 255, 255)')},mode);
  const names=await f.locator('.blocklyToolboxDiv .blocklyTreeLabel').allTextContents();
  console.log(names);
  if(mode) {
    const logic=f.locator('.go-logic-toggle');
    if(await logic.getAttribute('aria-expanded')==='false') await logic.click();
    await f.locator('.blocklyTreeRow').filter({hasText:'Operators'}).first().click({timeout:4000});
    const ops=await f.locator('.blocklyFlyout [data-id^="go_operator_"]').evaluateAll(nodes=>nodes.map(n=>n.dataset.id.slice(12)));
    assert.deepEqual(ops,['math','comparison','and_or','not','range','random','round468','function','remainder','join','find','length','contains','convert']);
    await s.waitForTimeout(350);
    await s.screenshot({path:'tmp/go468-operators.png'});
    await f.locator('.blocklyTreeRow').filter({hasText:'Events'}).first().click({timeout:4000});
    await logic.click();
    assert.equal(await f.locator('.blocklyTreeRow').filter({hasText:'Events'}).count(),1);
    await f.locator('.blocklyTreeRow').filter({hasText:'Events'}).waitFor({state:'hidden',timeout:3000});
  } else assert.equal(await f.locator('.go-logic-toggle').count(),0);
  assert.ok(names.includes(mode?'Console':'Looks') && names.includes(mode?'Timer':'Sensing'));
  assert.equal(await f.evaluate(()=>brainBay.draft()),before);
  assert.equal(await f.evaluate(()=>getComputedStyle(document.querySelector('.blocklyDraggable .blocklyText')).fill),mode?'rgb(0, 0, 0)':'rgb(255, 255, 255)');
  console.log('PASS',mode,await f.evaluate(()=>getComputedStyle(document.querySelector('.blocklyDraggable .blocklyText')).fill));
 }
 await s.screenshot({path:'tmp/modern-test.png'});
 await t.screenshot({path:'tmp/overview-test.png'});
 await t.reload({waitUntil:'domcontentloaded'});
 await t.waitForFunction(()=>document.querySelector('#live iframe')?.contentDocument?.documentElement?.classList.contains('go-modern'));
 console.log('PASS restore');
 t.once('dialog',d=>d.accept());await Promise.all([t.waitForEvent('framenavigated',f=>f===t.mainFrame()),t.evaluate(()=>document.querySelector('#finish').click())]);
 }finally{await b.close()}
})();
