const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
const ctx=await b.newContext();let p=await ctx.newPage();p.setDefaultTimeout(25000);
p.on('pageerror',e=>console.log(e.message.slice(0,80)));
await p.goto('http://localhost:3100/brain-hub/index.html');
await p.click('#add');
await p.waitForFunction(()=>[...document.querySelectorAll('iframe')].every(f=>f.contentWindow.brainBay));
console.log('two sessions ready');
const rows=p.locator('article');
const isolation=await p.evaluate(()=>{const [a,b]=[...document.querySelectorAll('iframe')].map(f=>f.contentWindow);a.localStorage.setItem('test-bay','1');b.localStorage.setItem('test-bay','2');return [a.localStorage.getItem('test-bay'),b.localStorage.getItem('test-bay')]});assert.deepEqual(isolation,['1','2']);
const project=frame=>frame.evaluate(()=>window.brainBay.draft());
async function addWait(page,frame){
 const start=await frame.locator('.blocklyWorkspace:not(.blocklyFlyout) .blocklyBlockCanvas .blocklyDraggable').first().boundingBox();
 const wait=await frame.locator('.blocklyFlyout .blocklyDraggable').filter({hasText:/wait.*seconds/}).first().boundingBox();
 assert(start&&wait);
 if(wait.y+wait.height>page.viewportSize().height){
  await page.mouse.move(wait.x+20,page.viewportSize().height-90);
  await page.mouse.wheel(0,240);
  await page.waitForTimeout(300);
  Object.assign(wait,await frame.locator('.blocklyFlyout .blocklyDraggable').filter({hasText:/wait.*seconds/}).first().boundingBox());
 }
 await page.mouse.move(wait.x+15,wait.y+14);
 await page.mouse.down();
 await page.mouse.move(start.x+15,start.y+start.height+10,{steps:20});
 await page.mouse.up();
}
async function changed(frame,before){
 await frame.waitForFunction(old=>window.brainBay.draft()!==old,before,{timeout:8000});
}
async function matches(frame,expected){
 await frame.waitForFunction(x=>window.brainBay?.canvas()&&JSON.parse(window.brainBay.draft()).workspace===JSON.parse(x).workspace,expected,{timeout:25000});
}
async function changeSeconds(frame,seconds){
 const field=frame.locator('.blocklyWorkspace:not(.blocklyFlyout) .blocklyBlockCanvas .blocklyDraggable').first().getByText('1',{exact:true}).first();
 await field.click({timeout:4000});
 const input=frame.locator('input.blocklyHtmlInput');
 await input.press('Control+a');await input.pressSequentially(String(seconds));
 await input.press('Enter');
}

const students=[];
for(let i=0;i<2;i++){
 await rows.nth(i).getByText('QR nhóm').click();
 const link=p.locator('#pair a');
 await link.waitFor();
 const student=await b.newPage({viewport:{width:1024,height:768}});
 await student.goto(await link.getAttribute('href'));
 await student.getByText(/Đã kết nối Studio/).waitFor();
 const frame=student.frames()[1];
 const before=await project(frame);
 await addWait(student,frame);
 await changed(frame,before);
 await changeSeconds(frame,7+i);
 await frame.waitForFunction(n=>window.brainBay.draft().includes('>'+n+'<'),7+i);
 students.push(frame);
}
await p.setViewportSize({width:390,height:780});
await p.locator('#switcher button').first().click();
await p.close();
p=await ctx.newPage();
await p.goto('http://localhost:3100/brain-hub/index.html');
await p.setViewportSize({width:390,height:780});
assert.equal(await p.locator('#switcher button').count(),2);
await p.locator('#switcher button').first().waitFor();
assert.equal(await p.locator('#switcher button').first().getAttribute('aria-pressed'),'true');
await p.locator('#live iframe').first().waitFor();
console.log('PASS teacher tab reopened');
for(const i of [0,1,0,1,0]){
 await p.locator('#switcher button').nth(i).click();
 const view=p.locator('#live .shared:not([hidden]) iframe');
 await view.waitFor();
 const frame=await (await view.elementHandle()).contentFrame();
 await matches(frame,await project(students[i]));
 assert.equal(await view.getAttribute('title'),'Cùng sửa bài nhóm '+(i+1));
 await p.locator('.log-open.current').click();
 await p.locator('.history[open] .drawing img').waitFor();
 await p.locator('.history[open] .close').click();
 console.log('PASS group',i+1,'workspace and history');
}
if(!await p.locator('#finish').isVisible())await p.click('#toggle');
p.once('dialog',d=>d.accept());
await Promise.all([p.waitForEvent('load'),p.click('#finish')]);
assert.equal(await p.locator('#switcher button').count(),1);
console.log('PASS explicit finish');
}finally{await b.close()}})()
