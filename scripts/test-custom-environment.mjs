import {chromium,expect} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:850}});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
try{
 await page.addInitScript(()=>{
  let build;
  Object.defineProperty(window,'mxBuildSurroundings',{configurable:true,get:()=>build,set:f=>{
   build=(...args)=>{
    const group=f(...args);
    window.renderedEnvironment={...args[4],objects:group.children.length};
    return group;
   };
  }});
 });
 await page.goto((process.env.BASE_URL||'http://localhost:3100')+'/challenges/custom');
 await page.locator('.env-panel summary').click();
 for(const theme of ['park','desert','alpine','city']){
  await page.locator('.env-themes button:has(.'+theme+')').click();
  await expect(page.locator('[data-environment="'+theme+'"]')).toHaveCount(1);
 }
 await page.locator('[title="Ctrl+Z"]').click();
 await expect(page.locator('[data-environment="alpine"]')).toHaveCount(1);
 await page.locator('[title="Ctrl+Y"]').click();
 await page.locator('.env-panel select').first().selectOption('night');
 await page.locator('.env-panel select').last().selectOption('9');
 await page.waitForTimeout(600);
 await page.screenshot({path:'artifacts/environment-editor.png'});
 await page.locator('.designer .launch').click();
 await page.waitForURL(/blocky.*custom-/);
 await page.waitForSelector('iframe[src*="blocky"]');
 const frame=await page.locator('iframe[src*="blocky"]').elementHandle().then(el=>el.contentFrame());
 await frame.waitForFunction(()=>window.renderedEnvironment,{},{timeout:18000});
 const result=await frame.evaluate(()=>window.renderedEnvironment);
 console.log(result);
 expect(result).toMatchObject({theme:'city',light:'night',density:9});
 expect(result.objects).toBeGreaterThan(3);
 expect(result.objects).toBeLessThan(12);
 expect(errors).toEqual([]);
}finally{await browser.close()}
