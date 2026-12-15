import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
const p=await b.newPage({viewport:{width:1440,height:900}});
const errors=[];p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
await p.addInitScript(()=>{
 const move={type:'vex_drive_for',fields:{DIRECTION:'FORWARD',UNIT:'MM'},inputs:{DISTANCE:{shadow:{type:'math_number',fields:{NUM:4500}}}}};
 localStorage.setItem('robocode.workspace.draft.exercise.straight',JSON.stringify({blocks:{languageVersion:0,blocks:[{type:'robot_when_started',x:390,y:50,next:{block:move}}]}}));
});
await p.goto('http://localhost:3100/challenges');
await p.locator('.problem-list button').first().waitFor();
await p.locator('button.open-preview').click();
await p.locator('dialog[open] img').evaluate(img=>img.decode());
await p.keyboard.press('Escape');
await p.screenshot({path:'artifacts/problems.png'});
const rows=p.locator('.problem-list button.row');
await rows.nth(2).click();
const title=await p.locator('#question h2').innerText();
const total=Number((await p.locator('.challenge-count').innerText()).split('/')[1].trim().split(' ')[0]);
for(let n=await rows.count();n<total;n=await rows.count()){
 await p.locator('.challenge-count').scrollIntoViewIfNeeded();
 await rows.nth(n).waitFor({timeout:4000});
}
assert.equal(await rows.count(),total);
assert.equal(await p.locator('#question h2').innerText(),title);
await p.evaluate(()=>window.scrollTo(0,0));
await p.getByLabel('Độ khó').selectOption('2');
assert.ok(await rows.evaluateAll(items=>items.every(item=>item.querySelector('.lv2'))));
assert.ok(await rows.count()>=10 && await rows.count()<total);
await p.getByLabel('Độ khó').selectOption('-1');
await p.getByRole('searchbox').fill('duong thang');
await p.locator('aside a').click();
await p.waitForURL('**/blocky?challenge=straight');
const f=p.frameLocator('iframe').first();
await f.locator('.studio-header .run-button').click();
await p.waitForTimeout(1500);
console.log(await p.evaluate(()=>localStorage.getItem('mx.challenge.straight')), (await f.locator('body').innerText()).slice(-265));
await p.waitForFunction(()=>localStorage.getItem('mx.challenge.straight')==='done',null,{timeout:60000});
await p.goto('http://localhost:3100/challenges');
await p.getByLabel('Trạng thái').selectOption('3');
await p.getByText('Giải lại →').waitFor();
assert.deepEqual(errors,[]);
console.log('PASS');
} finally{await b.close()}
