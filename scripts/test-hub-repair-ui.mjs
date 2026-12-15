import {chromium,expect} from '@playwright/test';
import fs from 'node:fs';
const project=JSON.parse(fs.readFileSync('public/library/reference/go-code-base-2-0.json'));
project.parts=project.parts.filter(p=>p.id!=='hub-post-2');
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1450,height:930}});
 page.on('pageerror',e=>console.error(e.message));
 await page.addInitScript(p=>localStorage.setItem('mindx-vexgo-assembly-v1',JSON.stringify(p)),project);
 await page.goto((process.env.BASE_URL||'http://localhost:3100')+'/assembly/editor.html');
 await page.waitForFunction(()=>window.mindxAssembly);
 await page.locator('#inspector-tab-0').click();
 const fix=page.locator('#connection-review .primary');
 const status=page.locator('#status');
 console.log(await page.locator('#connection-review').innerText());
 await fix.click({timeout:10000});
 await expect(status).toContainText('Đã bổ sung',{timeout:15000});
 await expect(fix).toHaveCount(0);
 await page.keyboard.press('Control+z');
 await expect(fix).toHaveCount(1,{timeout:10000});
 console.log('Hub repair and undo OK');
}finally{await browser.close()}
