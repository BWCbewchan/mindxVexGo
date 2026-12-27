const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:800,height:490},hasTouch:true,isMobile:true});
    page.setDefaultTimeout(45000);
    await page.route('**/test-devices',r=>r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}iframe{width:100vw;height:100dvh;border:none}</style><iframe allow="bluetooth \'none\'" src="/editor/index.html?brainBay='+ (process.env.HUB_TEACHER?'coach1':'student') +'&amp;room=112233445566778899aabbcc"></iframe>'}));
    await page.goto('http://localhost:3100/test-devices');
    const p=page.frames()[1];
    await p.waitForFunction(()=>window.brainBay?.canvas());
    await p.locator('.side_panel_btn:visible').first().tap();
    await p.getByText('Add a device',{exact:false}).first().tap();
    await p.getByText('CUSTOM ROBOT',{exact:true}).first().tap();
    await p.getByText("DRIVETRAIN",{exact:true}).first().tap();
    page.setDefaultTimeout(7000);
    await p.locator('#rc_card .port_select_btn').filter({hasText:'1'}).first().tap();
    await p.waitForTimeout(450);
    await p.locator('#rc_card .port_select_btn').filter({hasText:'4'}).first().tap();
    await p.waitForTimeout(650);
    const close=p.locator('#side_panel .tab_btn:has(img[src*="ARROW-CLOSE"])');
    const card=p.locator('#rc_card[data-for-device="smartdrive"]');
    async function checkControl(button,label){
      const result=await button.evaluate(async el=>{
        await Promise.allSettled(document.getAnimations().filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished));
        const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
        return r.left>=0&&r.top>=0&&r.right<=visualViewport.width+1&&r.bottom<=visualViewport.height+1&&
          el.contains(document.elementFromPoint(x,y)) || [visualViewport.width,visualViewport.height,r.toJSON(),document.elementFromPoint(x,y)?.outerHTML.slice(0,120)];
      });
      assert.equal(result,true,label+' obscured at '+JSON.stringify(page.viewportSize()));
    }
    for(const [width,height] of [[800,490],[768,915],[1024,600],[390,630],[320,514],[568,260],[800,490]]){
      await page.setViewportSize({width,height});
      await p.waitForFunction(([w,h])=>visualViewport.width>=w-1&&visualViewport.height>=h-1,[width,height]);
      await checkControl(close,'Close');
      for(const label of ['CANCEL','DONE'])await checkControl(card.getByRole('button',{name:label,exact:true}),label);
      console.log('PASS',width,height);
    }
    await card.getByRole('button',{name:'DONE',exact:true}).tap();
    await p.waitForFunction(()=>JSON.parse(brainBay.draft()).rconfig.some(x=>x.deviceClass==='smartdrive'&&String(x.port)==='1,4'));
    await p.locator('#side_panel .rc_card.collapsed').filter({hasText:/Drivetrain/i}).first().tap();
    await card.getByRole('button',{name:'CANCEL',exact:true}).tap();
    await close.tap();
    await p.locator('#side_panel.collapsed').waitFor({state:'attached'});
    console.log('PASS Done, Cancel and close');
  }finally{await browser.close()}
})()
