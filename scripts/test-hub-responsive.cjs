const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 const page=()=>browser.newPage({viewport:{width:390,height:780},isMobile:true,hasTouch:true});
 const t=await page(),s=await page(),errors=[];
 for(const p of [t,s]){p.setDefaultTimeout(45000);p.on('pageerror',e=>errors.push(e.message))}
 await t.goto('http://localhost:3100/brain-hub/index.html');
 await t.locator('#add').tap();
 await t.locator('article .qr').first().tap();
 await s.goto(await t.locator('#pair a').getAttribute('href'));
 async function ready(){
  await s.getByText(/Đã kết nối Studio/).waitFor();
  await t.locator('#group-trigger').tap();
  await t.locator('#switcher button').first().tap();
  await t.waitForFunction(()=>document.querySelector('#live .shared:not([hidden]) iframe')?.inert===false);
  if(await t.locator('#groups').isVisible())await t.locator('#toggle').tap();
 }
 await ready();
 const issues=[];
 async function check(p,selectors){
  issues.push(...await p.evaluate(sel=>sel.flatMap(q=>{
   const el=document.querySelector(q),r=el?.getBoundingClientRect();
   if(!r||!r.width||!r.height||r.left< -1||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1||!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))return [[innerWidth,innerHeight,q,Math.round(r?.right),Math.round(r?.bottom),r&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.className]];
   return [];
  }),selectors));
 }
 for(const [width,height] of [[320,568],[568,320],[390,844],[844,390],[768,1024],[1024,768],[800,1280],[1280,800],[1366,768]]){
  for(const p of [t,s])await p.setViewportSize({width,height});
  await t.waitForFunction(()=>document.querySelector('#live iframe').clientHeight>0);
  await t.locator('.log-open.current').waitFor();
  await t.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  await check(t,['#toggle','#stop','#group-prev','#group-trigger','#group-next','.log-open.current','#live .shared:not([hidden]) iframe']);
  await t.locator('#group-next').tap();
  await t.waitForFunction(()=>document.querySelector('#group-trigger .gp-label').textContent==='Nhóm 2'&&document.querySelector('section iframe.active')?.contentWindow.brainBay?.canvas());
  await t.locator('#group-prev').tap();
  await t.waitForFunction(()=>document.querySelector('#group-trigger .gp-label').textContent==='Nhóm 1'&&document.querySelector('#live .shared:not([hidden]) iframe')?.inert===false);
  if(await t.locator('#teacher-run').isVisible())await check(t,['#teacher-run','#teacher-stop']);
  await check(s,['#student-fullscreen','iframe']);
  if(await s.locator('#run').isVisible())await check(s,['#run','#halt']);
  const f=s.frames()[1];await f.locator('.bay-toggle').tap();
  await check(f,['.bay-tools button:last-child']);await f.locator('.bay-tools button').last().tap();
  await t.locator('.log-open.current').tap();
  await t.locator('.history[open] .drawing img').waitFor({state:'attached'});
  await check(t,['.history[open] .close','.history[open] .drawing','.history[open] .timeline','.history[open] .zoom-fit']);
  await t.locator('.history[open] .close').tap();
  console.log(width,height,issues.filter(x=>x[0]===width));
 }
 for(const p of [s,t]){
  await p.goto('about:blank');await p.goBack();await ready();
  await p.goForward();await p.goBack();await ready();
  console.log('Back/forward OK',p===t?'teacher':'student');
 }
 assert.deepEqual(issues,[]);assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})();
