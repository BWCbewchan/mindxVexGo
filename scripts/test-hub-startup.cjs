const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
const b=await chromium.launch({channel:'chrome'});
try{
 const p=await b.newPage(),errors=[],requests=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(r.url().includes('/editor/index.html?brainBay='))requests.push(new URL(r.url()).searchParams.get('brainBay'))});
 await p.addInitScript(()=>{if(window===top&&!localStorage.getItem('mindx-go-class-v1'))localStorage.setItem('mindx-go-class-v1',JSON.stringify({lesson:'1234567890abcdef12345678',active:2,groups:[1,2,3,4].map(n=>({n}))}))});
 const start=Date.now();
 await p.goto('http://localhost:3100/brain-hub/index.html',{waitUntil:'domcontentloaded'});
 const ready=()=>p.waitForFunction(()=>document.querySelector('section iframe.active')?.contentWindow.brainBay?.canvas()&&document.querySelector('.studio-loader')?.hidden);
 await ready();console.log('First ready ms',Date.now()-start,requests);assert.deepEqual(requests,['3']);
 for(const selector of ['#group-prev','#group-next','#group-prev','#group-next']){
  await p.click(selector);await ready();console.log(selector,Date.now()-start,requests)
 }
 assert.deepEqual(errors,[]);
 let failed=false;
 await p.route('**/controller-bridge.js*',r=>{if(!failed){failed=true;console.log('blocked');return r.abort()}return r.continue()});
 await p.reload({waitUntil:'domcontentloaded'});
 await p.locator('.studio-loader button').click({timeout:25000});await ready();
 assert(failed);console.log('PASS failed bundle retry',requests)
}finally{await b.close()}
})();
