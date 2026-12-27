const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({channel:'chrome'});
try{
 const t=await browser.newPage({viewport:{width:1366,height:800}}),students=[];
 function trace(page){page.on('response',async res=>{if(!res.url().endsWith('/studio/relay'))return;try{const a=res.request().postDataJSON();if(!['edit','live'].includes(a.action))return;const b=await res.json();if(a.draft||b.draft)console.log(a.action,a.revision,a.draft?.length,'=>',b.revision,b.draft&&JSON.parse(b.draft).workspace.match(/>[0-9]+</g))}catch{}})}
 trace(t);
 t.setDefaultTimeout(45000);
 await t.goto(''+(process.env.HUB_URL||'http://localhost:3100')+'/brain-hub/index.html');
 await t.click('#add');
 async function select(i){
  await t.click('#group-trigger');await t.locator('#switcher button').nth(i).click();
 }
 async function edit(frame,n){
  await frame.evaluate(async n=>{
   const d=JSON.parse(brainBay.draft());
   d.workspace='<xml><block type="go_events_when_started" x="450" y="100" id="start"><next><block type="go_control_wait" id="wait"><value name="DURATION"><shadow type="math_positive_number" id="seconds"><field name="NUM">'+n+'</field></shadow></value></block></next></block></xml>';
   await brainBay.applyDraft(JSON.stringify(d));document.dispatchEvent(new Event('pointerup'));
  },n)
 }
 async function verify(i,n){
  const view=t.locator('#live .shared:not([hidden]) iframe');
  await view.waitFor();
  const f=await (await view.elementHandle()).contentFrame();
  await f.waitForFunction(n=>window.brainBay?.canvas()&&brainBay.draft().includes('>'+n+'<'),n,{timeout:35000,polling:150}).catch(async e=>{console.log('error',f.url().split('&')[0],await f.evaluate(()=>JSON.parse(brainBay.draft()).workspace),await t.locator('#live .shared:not([hidden])').innerText());throw e});
  await t.waitForFunction(()=>{const el=document.querySelector('#live .shared:not([hidden]) iframe');return el&&!el.inert&&document.querySelector('.studio-loader').hidden});
  const hit=await view.evaluate(el=>{
   const r=el.getBoundingClientRect();
   return document.elementFromPoint(r.left+r.width*.65,r.top+r.height*.48)?.title;
  });
  console.log('selected',i+1,'expected seconds',n,'receives touch:',hit);
  assert.equal(hit,await view.getAttribute('title'));
  assert.equal(await t.locator('#live .shared iframe:visible').count(),1);
  return f;
 }
 for(let i=0;i<2;i++){
  await select(i);
  if(!await t.locator('#groups').isVisible())await t.click('#toggle');
  await t.locator('article .qr').nth(i).click();
  await t.locator('#pair a').waitFor();
  const s=await browser.newPage({viewport:{width:1024,height:768},hasTouch:true});
  trace(s);const url=new URL(await t.locator('#pair a').getAttribute('href'));
  if(process.env.HUB_URL)assert.equal(url.origin,process.env.HUB_URL);
  await s.goto(url.href);
  await s.getByText(/Đã kết nối Studio/).waitFor({timeout:45000});
  const frame=s.frames().find(f=>f.url().includes('brainBay=student'));await frame.waitForFunction(()=>window.brainBay?.canvas());students.push(frame);console.log('paired',i);await t.waitForFunction(()=>document.querySelector('#live .shared:not([hidden]) iframe')?.inert===false);await s.waitForTimeout(800);
  await edit(frame,7+i);
  await t.waitForFunction(n=>document.querySelector('#live .shared:not([hidden]) iframe')?.contentWindow.brainBay?.draft()?.includes('>'+n+'<'),7+i).catch(async e=>{console.log(i,await s.locator('header').innerText(),await t.locator('#live .shared:not([hidden])').innerText(),await frame.evaluate(()=>JSON.parse(brainBay.draft()).workspace.slice(-275)));throw e});
 }
 await select(0);await verify(0,7);
 await Promise.all(students.map((f,i)=>edit(f,21+i)));
 for(const i of [1,0,1,0]){await select(i);await verify(i,21+i)}
 const first=await verify(0,21);
 await edit(first,39);
 await students[0].waitForFunction(()=>brainBay.draft().includes('>39<'));
 assert(await students[1].evaluate(()=>brainBay.draft().includes('>22<')));
 console.log('PASS teacher edit isolated');
 console.log('before reload',await t.evaluate(()=>Array.from(document.querySelectorAll('.shared iframe'),f=>JSON.parse(f.contentWindow.brainBay.draft()).workspace.match(/>[0-9]+</g))));const start=Date.now();await t.reload({waitUntil:'commit'});
 await verify(0,39);console.log("F5 paired ms",Date.now()-start);await select(1);await verify(1,22);
 await Promise.all(students.map((f,i)=>edit(f,61+i)));
 await verify(1,62);await select(0);await verify(0,61);
 console.log('PASS both students edited after teacher reload without rejoining');
 for(const frame of students)console.log('student status',await frame.page().locator('header').innerText());
 t.once('dialog',d=>d.accept());
 await Promise.all([t.waitForEvent('framenavigated',f=>f===t.mainFrame()),t.evaluate(()=>document.querySelector('#finish').click())]);
}finally{await browser.close()}
})();
