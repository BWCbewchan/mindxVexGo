const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 const page=await browser.newPage()
 await page.addInitScript(()=>{
  window.calls=0
  Object.defineProperty(navigator,'bluetooth',{value:{requestDevice:async()=>{window.calls++;return {id:'test-A',gatt:{connected:false}}}}})
 })
 await page.goto('http://localhost:3100/brain-hub/index.html')
 const f=page.frames()[1]
 await f.waitForFunction(()=>window.brainBay?.radio()?.idle)
 await f.locator('.brain_button').first().waitFor({state:'attached',timeout:10000})
 assert.equal(await f.locator('.brain_button:visible').count(),0)
 await f.evaluate(()=>{
  window.connected=false;window.runs=0;window.stops=0
  window.brainBay={...brainBay,connected:()=>window.connected,
   stop:()=>window.stops++,runShared:()=>window.runs++,
   connect:async retry=>{
    const request=()=>navigator.bluetooth.requestDevice({})
    const d=await (retry?window.__bayRadio.resume(request):request())
    if(d.id!=='test-A')throw Error()
    window.connected=true
   },disconnect:()=>{window.connected=false}}
 })
 const button=page.locator('article button').nth(1)
 await button.click()
 await page.getByText('Ngắt Brain',{exact:true}).waitFor()
 await f.evaluate(()=>window.connected=false)
 await page.getByText('Hủy tự nối',{exact:true}).waitFor()
 await page.getByText('Ngắt Brain',{exact:true}).waitFor({timeout:20000})
 assert.deepEqual(await f.evaluate(()=>[calls,runs,stops]),[1,0,1])
 await button.click()
 await page.getByText('Kết nối',{exact:true}).waitFor()
 console.log('PASS station-only button, reuse locked device, stop on drop, no auto-run, manual disconnect')
 }finally{await browser.close()}
})()
