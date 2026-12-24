import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {homedir} from 'node:os';
import fs from 'node:fs';
const browser=await chromium.launch({channel:'chrome'});
try{
for(const [url,width] of [['http://127.0.0.1:3100/iq-print/index.html',1440],[pathToFileURL(homedir()+'/Downloads/VEX-IQ-Print-Catalog/index.html').href,390]]){
 const page=await browser.newPage({viewport:{width,height:900}});
 page.setDefaultTimeout(10000);
 await page.goto(url);
 assert.equal(await page.locator('#grid article').count(),24);
 await page.locator('#more').click();
 assert.equal(await page.locator('#grid article').count(),48);
 await page.locator('select').first().selectOption('kit');
 assert.match(await page.locator('#count').innerText(),/^114 /);
 await page.locator('input[type=search]').fill('228-2500-060');
 assert.equal(await page.locator('#grid article').count(),1);
 await page.waitForFunction(()=>document.querySelector('figure img').naturalWidth>0);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 for(const ext of ['stl','3mf']){
 const [dl]=await Promise.all([page.waitForEvent('download'),page.locator('footer a').filter({hasText:ext.toUpperCase()}).click()]);
 assert(fs.readFileSync(await dl.path()).equals(fs.readFileSync('public/iq-print/228-2500-060.'+ext)));
 }
 await page.locator('button[type=reset]').click();
 await page.waitForFunction(()=>document.querySelectorAll('#grid article').length===24);
 await page.screenshot({path:'artifacts/iq-'+width+'.png'});
 console.log('PASS',width,url);
}
} finally{await browser.close()}
