import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
 const p=await browser.newPage();
 p.on('pageerror',console.error);
 p.setDefaultTimeout(15000);
 await p.goto('http://127.0.0.1:3100/',{waitUntil:'domcontentloaded'});
 await p.locator('.lp-actions a[href*="iq-print"]').click();
 await p.locator('input[type=search]').fill('228-2500-060');
 await p.locator('.part-link').click();
 const canvas=p.locator('#stage canvas');
 await canvas.waitFor();
 const before=await canvas.screenshot();
 const box=await canvas.boundingBox();
 await p.mouse.move(box.x+180,box.y+170);await p.mouse.down();await p.mouse.move(box.x+320,box.y+220,{steps:8});await p.mouse.up();
 const after=await canvas.screenshot();assert(!before.equals(after));
 await p.mouse.wheel(0,-240);assert(!after.equals(await canvas.screenshot()));
 for(const btn of await p.locator('#angles button').all())await btn.click();
 await p.screenshot({path:'artifacts/iq-detail.png'});
 await p.locator('#return').click();
 await p.locator('.part-link').waitFor();assert.equal(await p.locator('.part-link').count(),1);
 await p.setViewportSize({width:390,height:844});
 await p.goto('http://127.0.0.1:3100/iq-print/index.html#part/228-2500-043');
 await canvas.waitFor();assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.reload();await canvas.waitFor();
 console.log('PASS landing, detail, rotate, zoom, presets, return, mobile, deep link');
} finally{await browser.close()}
