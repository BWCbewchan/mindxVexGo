const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 try{
 const p=await b.newPage({viewport:{width:878,height:857}});
 await p.goto('http://localhost:3100/brain-hub/index.html');
 await p.waitForFunction(()=>document.querySelector('iframe')?.contentWindow.brainBay);
 const f=p.frames()[1];
 await f.locator('.side_panel_btn:visible').first().click();
 await f.getByText('Add a device',{exact:false}).first().click();
 for(const width of [878,1350,1800,768,1100]){
   await p.setViewportSize({width,height:857});
   await p.waitForTimeout(400);
   assert(await f.evaluate(()=>{const r=document.querySelector('#rc_card').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.width>0}));
   assert.equal(await p.locator('article li').count(),4);
   assert.equal(await p.locator('.eye-monitor output').count(),2);
   assert.equal(await f.evaluate(()=>window.brainBay.eye()),null);
   assert(await p.locator('.eye-monitor').evaluate(el=>el.scrollWidth<=el.clientWidth));
   assert.deepEqual(await f.evaluate(()=>window.brainBay.ports()),[]);
   await p.click(width>1060?'#toggle':'#collapse');
   assert(await p.locator('#groups').isHidden());
   assert.equal(await p.locator('#toggle').getAttribute('aria-expanded'),'false');
   assert(await p.locator('#stop').isVisible());
   await p.click('#toggle');
   assert(await p.locator('#groups').isVisible());
   assert.equal(p.frames()[1],f);
   console.log(width,'OK');
 }
 if(await p.isVisible('#fullscreen')){
  await p.click('#fullscreen');
  await p.waitForFunction(()=>!!document.fullscreenElement);
  await p.click('#fullscreen');
  await p.waitForFunction(()=>!document.fullscreenElement);
  console.log('fullscreen OK');
 }
 }finally{await b.close()}
})()
