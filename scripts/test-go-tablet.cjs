const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
 const p=await b.newPage({hasTouch:true,isMobile:true,viewport:{width:1024,height:690}});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://localhost:3100/editor/index.html?brainBay=student');
 await p.waitForFunction(()=>window.brainBay?.canvas());
 await p.evaluate(async()=>{const d=JSON.parse(brainBay.draft());d.workspace='<xml><block type="go_events_when_started" x="390" y="150"><next><block type="go_looks_set_bumper_color" id="attached"></block></next></block><block type="go_looks_set_bumper_color" id="loose" x="505" y="40"></block></xml>';await brainBay.applyDraft(JSON.stringify(d))});
 await p.waitForTimeout(600);
for(const id of ['loose','attached']){
 const field=p.locator('[data-id="'+id+'"] .blocklyEditableText').last();
 const r=await field.boundingBox();console.log(id,r);
 await p.touchscreen.tap(r.x+r.width/2,r.y+r.height+2);
 await p.waitForTimeout(320);
 const green=p.getByText('green',{exact:true}).last();
 if(!await green.isVisible()){console.log(await field.evaluate(e=>e.outerHTML.slice(0,220)));throw Error('dropdown not visible')}
 await green.tap({timeout:3000});
 await p.waitForFunction(id=>document.querySelector('[data-id="'+id+'"]').textContent.includes('green'),id,{timeout:3000});
 console.log('PASS',id);
}

const cdp=await p.context().newCDPSession(p);
const block=p.locator('[data-id="loose"]');
const original=await block.boundingBox();
const x=original.x+14,y=original.y+15;
for(let i=0;i<=12;i++){
 await cdp.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x:x+i*8,y:y+i*3}]});
}
await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
await p.waitForTimeout(400);
const moved=await block.boundingBox();
if(Math.abs(moved.x-original.x)<40||await p.getByText('off',{exact:true}).last().isVisible())throw Error('Drag failed or opened dropdown');
if(errors.length)throw Error(errors.join(' '));
console.log('PASS touch drag');
}finally{await b.close()}})()
