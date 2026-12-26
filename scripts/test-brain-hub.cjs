const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
const p=await b.newPage();p.setDefaultTimeout(25000);
p.on('pageerror',e=>console.log(e.message.slice(0,80)));
await p.goto('http://localhost:3100/brain-hub/index.html');
await p.click('#add');
await p.waitForFunction(()=>[...document.querySelectorAll('iframe')].every(f=>f.contentWindow.brainBay));
console.log('two sessions ready');
const rows=p.locator('article');
const isolation=await p.evaluate(()=>{const [a,b]=[...document.querySelectorAll('iframe')].map(f=>f.contentWindow);a.localStorage.setItem('test-bay','1');b.localStorage.setItem('test-bay','2');return [a.localStorage.getItem('test-bay'),b.localStorage.getItem('test-bay')]});assert.deepEqual(isolation,['1','2']);
await rows.first().getByText('QR nhóm').click();
await p.locator('#pair img').first().waitFor();
assert.equal(await p.locator('#pair img').count(),1);
await p.getByText('Ẩn mã').click();
await rows.first().getByText('Xem QR').click();
assert.equal(await p.locator('#pair img').count(),1);
await p.click('#toggle');
assert.equal(await p.locator('aside').isVisible(),false);
await p.click('#toggle');
console.log('PASS one QR, hide/reopen and sidebar');
const href=await p.locator('#pair a').first().getAttribute('href');
const s=await b.newPage({viewport:{width:1024,height:768},hasTouch:true,isMobile:true});s.setDefaultTimeout(20000);await s.goto(href);
await s.waitForFunction(()=>document.querySelector('iframe').contentWindow.brainBay);
s.on('pageerror',err=>console.log(err.message));
await p.locator('#pair img').waitFor({state:'detached'});
await rows.first().getByText(/Học viên đã kết nối Studio/).waitFor({timeout:12000}).catch(async e=>{console.log(await s.locator('header span').innerText());throw e});
const img=p.locator('#live iframe');
await img.waitFor();
await p.waitForFunction(()=>document.querySelector('#live iframe')?.inert===false);
let f=s.frames()[1],teacher=await (await img.elementHandle()).contentFrame();
const project=frame=>frame.evaluate(()=>window.brainBay.draft());
const robotBefore=await project(p.frames()[1]);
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
 await frame.waitForFunction(x=>JSON.parse(window.brainBay.draft()).workspace===JSON.parse(x).workspace,expected,{timeout:9000});
}
const old=await project(f);
await matches(teacher,old);
await addWait(s,f);
await changed(f,old);
await matches(teacher,await project(f));
console.log('PASS student to teacher');
await p.locator('#switcher button').nth(1).click();
await img.waitFor({state:'hidden'});
await changeSeconds(f,3);
await changed(f,await project(teacher));
await p.locator('#switcher button').first().click();
await img.waitFor();
await matches(teacher,await project(f));
console.log('PASS group switch and updates while away');
const second=await project(teacher);
await addWait(p,teacher);
await changed(teacher,second);
await matches(f,await project(teacher)).catch(async e=>{
 console.log(await s.locator('header').innerText(),await p.locator('#live .shared').innerText());
 for(const frame of [teacher,f])console.log(JSON.parse(await project(frame)).workspace.slice(-520));
 throw e;
});
assert.equal(await project(p.frames()[1]),robotBefore);
console.log('PASS teacher to student, hardware workspace unchanged');
await rows.last().getByText('Nhóm 2').click();
assert(await img.isHidden());
await rows.first().getByText('Nhóm 1').click();
await img.waitFor();
assert.equal(await p.locator('#pair img').count(),0);
async function changeSeconds(frame,seconds){
 const field=frame.locator('.blocklyWorkspace:not(.blocklyFlyout) .blocklyBlockCanvas .blocklyDraggable').first().getByText('1',{exact:true}).first();
 await field.click({timeout:4000});
 const input=frame.locator('input.blocklyHtmlInput');
 await input.press('Control+a');await input.pressSequentially(String(seconds));
 await input.press('Enter');
}
await changeSeconds(teacher,5);
await teacher.waitForFunction(()=>window.brainBay.draft().includes('>5<'),null,{timeout:3500});
await matches(f,await project(teacher));
console.log('PASS teacher edits seconds');
await s.context().setOffline(true);
await addWait(s,f);
await addWait(p,teacher);
await rows.first().getByText(/Học viên mất kết nối/).waitFor({timeout:18000});
await s.context().setOffline(false);
await rows.first().getByText(/Học viên đã kết nối Studio/).waitFor();
await s.getByText('Nhận bản bên kia').click({timeout:8000});
await matches(f,await project(teacher));
console.log('PASS conflict and explicit choice');
const saved=await project(teacher);
await s.reload();
await s.getByText(/Đã kết nối Studio/).waitFor();
f=s.frames()[1];
await matches(f,saved);
console.log('PASS student reload');
assert.equal(await s.locator('#submit').count(),0);
assert.equal(await f.evaluate(()=>!!navigator.bluetooth),false);
assert.equal(await p.locator('#back').count(),0);
await p.click('#stop');
await p.waitForTimeout(800);console.log(await p.locator('article small').allTextContents());
p.once('dialog',d=>d.accept());await rows.first().getByText('Ngắt học viên').click();
await rows.first().getByText('QR nhóm').click();
await p.locator('#pair a').waitFor();
await s.goto(await p.locator('#pair a').getAttribute('href'));
await s.waitForFunction(()=>document.querySelector('iframe').contentWindow.brainBay?.canvas()&&!window.frames[0].brainBay.draft().includes('go_control_wait'));
await s.getByText(/Đã kết nối Studio/).waitFor();
assert(!JSON.parse(await project(s.frames()[1])).workspace.includes('go_control_wait'));
console.log('PASS new QR on same browser uses separate storage');
}finally{await b.close()}})()
