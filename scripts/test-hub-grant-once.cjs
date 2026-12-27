const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 try{
 const p=await b.newPage(),s=await b.newPage({viewport:{width:390,height:780},isMobile:true,hasTouch:true});
 for(const page of [p,s]){page.setDefaultTimeout(45000);page.on('pageerror',e=>console.log(e.message))}
 await p.goto((process.env.HUB_URL||'http://localhost:3100')+'/brain-hub/index.html');
 await p.waitForFunction(()=>document.querySelector('section iframe.active')?.contentWindow.brainBay?.canvas());
 await p.click('.qr');
 const url=await p.locator('#pair a').getAttribute('href');
 if(process.env.HUB_URL)assert.equal(new URL(url).origin,process.env.HUB_URL);
 await s.goto(url);
 await p.waitForFunction(()=>document.querySelector('#live iframe')?.inert===false);
 const dockFrame=s.frames().find(f=>f.url().includes('brainBay=student'));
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
 await p.getByRole('button',{name:'Khóa chạy',exact:true}).waitFor();
 let grants=0;
 p.on('request',r=>{if(r.url().endsWith('/studio/relay')&&r.postData()?.includes('"action":"grant"'))grants++});

 const hw=await (await p.locator('section iframe.active').elementHandle()).contentFrame();
 await hw.evaluate(()=>{
  const orig=window.brainBay;
  window.trace={runs:0,stops:0,running:false};
  window.brainBay={...orig,connected:()=>true,running:()=>trace.running,
    runShared:async(editor,valid,claim)=>{if(!valid()||(claim&&!await claim()))throw Error('cancelled');const data=editor.compileShared();if(!data.code)throw Error('empty');trace.runs++;trace.running=true},
    stop:()=>{trace.stops++;trace.running=false}};
 });

 for(const page of [p,s])page.on('response',r=>{if(!r.url().endsWith('/studio/relay'))return;try{const action=r.request().postDataJSON()?.action;if(r.status()>=400||['grant','start','claim','revoke','halt'].includes(action))console.log(action,r.status(),Date.now()-r.request().timing().startTime)}catch{}});
 const start=Date.now();
 await s.waitForFunction(()=>!document.querySelector('#run').hidden&&!document.querySelector('#run').disabled);
 console.log('access ms',Date.now()-start);
 await p.waitForTimeout(7500);
 assert.equal(await p.getAttribute('.grant','aria-pressed'),'false');
 assert.equal(grants,1);
 await s.click('#run',{timeout:9000});
 await hw.waitForFunction(()=>trace.running,null,{timeout:8000});
 await s.click('#halt');
 await hw.waitForFunction(()=>!trace.running);
 assert.equal(await hw.evaluate(()=>trace.runs),1);
 console.log('PASS automatic access, native compile, mock run and student stop');
 await s.click('#run');
 await hw.waitForFunction(()=>trace.runs===2,null,{timeout:8000});assert.equal(grants,1);
 await p.click('.grant');
 await hw.waitForFunction(()=>!trace.running);
 await s.waitForFunction(()=>document.querySelector('#run').disabled);
 await s.waitForFunction(()=>document.querySelector('.remote output').textContent.includes('đã khóa'));
 console.log('PASS default access, lock while running');
 await p.reload({waitUntil:'domcontentloaded'});
 await p.getByRole('button',{name:'Mở khóa chạy',exact:true}).waitFor();
 await p.waitForFunction(()=>document.querySelector('#live iframe')?.inert===false&&document.querySelector('section iframe.active')?.contentWindow.brainBay?.canvas());
 const again=await (await p.locator('section iframe.active').elementHandle()).contentFrame();
 await again.evaluate(()=>{const prev=window.brainBay;window.trace={runs:0};window.brainBay={...prev,connected:()=>true,running:()=>false,stop:()=>{},runShared:async()=>{trace.runs++}}});
 await p.waitForTimeout(3000);
 assert.equal(grants,1);assert(await s.isDisabled('#run'));
 await p.click('.grant');
 await s.waitForFunction(()=>!document.querySelector('#run').disabled);
 assert.equal(await again.evaluate(()=>trace.runs),0);
 console.log('PASS lock survives reload, unlock without running');
 p.once('dialog',d=>d.accept());
 await Promise.all([p.waitForEvent('framenavigated',f=>f===p.mainFrame()),p.evaluate(()=>document.querySelector('#finish').click())]);
}finally{await b.close()}
})();
