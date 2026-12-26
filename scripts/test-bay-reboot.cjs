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
  if(typeof brainBay.power!=='function')throw Error('Missing teacher power API')
  window.powerCalls=[]
  window.brainBay={...brainBay,power:async mode=>{powerCalls.push(mode);window.connected=false},eye:()=>({object:true,proximity:117}),connected:()=>window.connected,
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
 await page.getByText(/Độ gần 117/).waitFor()
 assert.deepEqual(await page.locator('.bay-power button').allTextContents(),['Tắt Brain'])
 const off=page.locator('.bay-power button')
 page.once('dialog',d=>d.dismiss())
 await off.click()
 assert.deepEqual(await f.evaluate(()=>powerCalls),[])
 page.once('dialog',d=>d.accept())
 await off.click()
 await page.locator('.bay-power output').filter({hasText:'bật nguồn bằng tay'}).waitFor()
 assert.deepEqual(await f.evaluate(()=>powerCalls),['off'])
 await page.getByText('Ngắt Brain',{exact:true}).waitFor({timeout:20000})
 assert.deepEqual(await f.evaluate(()=>[calls,runs,stops]),[1,0,1])
 console.log('PASS only power off, cancel, reconnect, no automatic run')
 await button.click()
 await page.getByText('Kết nối',{exact:true}).waitFor()
 console.log('PASS station-only button, reuse locked device, stop on drop, no auto-run, manual disconnect')
 }finally{await browser.close()}
})()
