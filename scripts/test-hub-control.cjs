const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 try{
 const p=await b.newPage(),s=await b.newPage({viewport:{width:390,height:780},isMobile:true,hasTouch:true});
 for(const page of [p,s]){page.setDefaultTimeout(13000);page.on('pageerror',e=>console.log(e.message))}
 await p.goto('http://localhost:3100/brain-hub/index.html');
 await p.waitForFunction(()=>document.querySelector('iframe').contentWindow.brainBay);
 await p.click('.qr');
 const url=await p.locator('#pair a').getAttribute('href');
 await s.goto(url);
 await p.waitForFunction(()=>document.querySelector('#live iframe')?.inert===false);
 const dockFrame=s.frames()[1];
 await dockFrame.locator('.bay-toggle').tap();
 await dockFrame.locator('.bay-tools button').nth(3).tap();
 await dockFrame.locator('.bay-tools button').last().tap();
 assert(await dockFrame.locator('.bay-tools').isHidden());
 assert.equal(await s.locator('#submit').count(),0);
 assert(await dockFrame.evaluate(()=>!navigator.bluetooth));
 assert(await dockFrame.locator('.tab_btn:has(img[src$="Go-remote-control.svg"])').isHidden());
 assert(await s.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log('PASS mobile dock, relay-only workspace and layout');
 assert(await s.isDisabled('#run'));
 assert(await p.isDisabled('.grant'));
 const hw=p.frames()[1];
 await hw.evaluate(()=>{
  const orig=window.brainBay;
  window.trace={runs:0,stops:0,running:false};
  window.brainBay={...orig,connected:()=>true,running:()=>trace.running,
    runShared:async(editor,valid,claim)=>{if(!valid()||(claim&&!await claim()))throw Error('cancelled');const data=editor.compileShared();if(!data.code)throw Error('empty');trace.runs++;trace.running=true},
    stop:()=>{trace.stops++;trace.running=false}};
 });
 await p.click('.grant');
 await s.click('#run');
 await hw.waitForFunction(()=>trace.running);
 await s.click('#halt');
 await hw.waitForFunction(()=>!trace.running);
 assert.equal(await hw.evaluate(()=>trace.runs),1);
 console.log('PASS teacher grant, native compile, mock run and student stop');
 await s.click('#run');
 await hw.waitForFunction(()=>trace.runs===2);
 await p.click('.grant');
 await hw.waitForFunction(()=>!trace.running);
 await s.waitForFunction(()=>document.querySelector('#run').disabled);
 console.log('PASS revoke while running');
 await p.click('#teacher-run');
 await hw.waitForFunction(()=>trace.runs===3&&trace.running);
 await p.click('#teacher-stop');
 await hw.waitForFunction(()=>!trace.running);
 console.log('PASS teacher runs shared workspace and stops without student grant');
 const student=s.frames()[1];
 const edit=async(value)=>student.evaluate(async v=>{
  const d=JSON.parse(brainBay.draft());
  const xml=new DOMParser().parseFromString(d.workspace,'application/xml');
  const old=xml.querySelector('next');
  if(old)old.remove();
  if(v)xml.querySelector('block').innerHTML='<next><block type="go_control_wait" id="wait"><value name="DURATION"><shadow type="math_positive_number" id="seconds"><field name="NUM">'+v+'</field></shadow></value></block></next>';
  d.workspace=new XMLSerializer().serializeToString(xml);
  await brainBay.applyDraft(JSON.stringify(d));
 },value);
 await edit(5);
 await p.getByText(/Lịch sử · 2 bản/).click();
 await p.locator('.history[open] .drawing img').waitFor();
 await edit(null);
 await p.getByText(/Xóa 1/).waitFor();
 p.once('dialog',d=>d.accept());
 await p.locator('.history').getByText('Khôi phục',{exact:true}).first().click();
 await student.waitForFunction(()=>brainBay.draft().includes('>5<'));
 assert.equal(await hw.evaluate(()=>trace.runs),3);
 console.log('PASS history add/delete/restore on student without motor start');
 await p.click('.grant');
 await s.click('#run');
 await hw.waitForFunction(()=>trace.runs===4);
 await s.context().setOffline(true);
 await hw.waitForFunction(()=>!trace.running);
 console.log('PASS loss of student heartbeat triggers stop request');
 await p.reload();
 await p.click('#archive summary');
 await p.locator('#archive button').filter({hasText:'Xóa 1'}).first().waitFor();
 const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#archive button').first().click()]);
 assert.equal(JSON.parse(require('fs').readFileSync(await download.path())).platform,'GO');
 console.log('PASS local history survives page reload and exports GO');
 }finally{await b.close()}
})()
