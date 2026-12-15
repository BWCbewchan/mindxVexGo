const {chromium,expect}=require('@playwright/test');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
 await page.route('**/robot-models/picker.js',async route=>{
   const response=await route.fetch();
   const body=(await response.text()).replace('live.add(new WeakRef(group));','window.testRobot=group; live.add(new WeakRef(group));');
   await route.fulfill({response,body});
 });
 await page.goto((process.env.BASE_URL||'http://localhost:3100')+'/blocky/index.html');
 for(const id of ['go-code-base-2-0','go-competition-advanced-2-0','rover','go-super-code-base-2-0']){
   await page.locator('.robot-menu summary').first().click();
   await page.locator('[data-id="'+id+'"]').click();
   await expect(page.locator('.mx-picker')).toBeHidden({timeout:15000});
   await page.waitForTimeout(300);
   const visual=await page.evaluate(()=>window.testRobot.children.filter(n=>n.visible).map(n=>n.name));
   console.log(id,visual);
   expect(visual).toEqual([id==='rover'?'RoverVisuals':id]);
 }
 expect(errors).toEqual([]);
 }finally{await browser.close()}
})();
