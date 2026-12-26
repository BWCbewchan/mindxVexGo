const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 const page=await browser.newPage()
 await page.addInitScript(()=>{
  window.calls=0
  Object.defineProperty(navigator,'bluetooth',{value:{requestDevice:async()=>{window.calls++;return {id:'test-A',gatt:{connected:false,getPrimaryServices:async()=>[{getCharacteristic:async uuid=>({
    properties:{read:true},readValue:async()=>{window.reads=(window.reads||0)+1;const bytes=new Uint8Array(20);bytes[5]=window.reads===1?128:32;return new DataView(bytes.buffer)}
   })}]}}}}})
 })
 await page.goto('http://localhost:3100/brain-hub/index.html')
 const f=page.frames()[1]
 await f.waitForFunction(()=>window.brainBay?.radio()?.idle)
 await f.locator('.brain_button').first().waitFor({state:'attached',timeout:10000})
 assert.equal(await f.locator('.brain_button:visible').count(),0)
 await f.evaluate(()=>{
  window.connected=false;window.runs=0;window.stops=0
  window.brainBay={...brainBay,readConfig:()=>window.__bayRadio.readConfig(),diagnostics:()=>[0,1,2,3].map(i=>({last:i===2&&window.at?{kind:'Motor',at:window.at}:undefined,fresh:!window.stale})),connected:()=>window.connected,
   stop:()=>window.stops++,runShared:()=>window.runs++,
   connect:async retry=>{
    const request=()=>navigator.bluetooth.requestDevice({})
    const d=await (retry?window.__bayRadio.resume(request):request())
    if(d.id!=='test-A')throw Error()
    window.device=d;d.gatt.connected=true;window.connected=true
   },disconnect:()=>{window.connected=false}}
 })
 const button=page.locator('article button').nth(1)
 await button.click()
 await page.getByText('Ngắt Brain',{exact:true}).waitFor()
 await page.getByText('Ghi mốc trước').click()
 await page.getByText(/Đã đọc cấu hình/).waitFor()
 await f.evaluate(()=>{window.at=Date.now()})
 await page.getByText('So sánh sau').click()
 const result=await page.locator('.port-compare output').innerText()
 assert.match(result,/Cổng 2 · Chưa có phản hồi mới · Cấu hình đổi/)
 assert.match(result,/Cổng 3 · Motor phản hồi/)
 await f.evaluate(()=>{window.stale=true})
 await page.locator('#switcher').getByText('Kiểm tra C3').waitFor()
 await page.getByText(/Gần nhất · Motor/).waitFor()
 console.log('PASS read-only comparison, channel 2 config only, channel 3 feedback and alert')
 await f.evaluate(()=>{window.device.gatt.connected=false;window.connected=false})
 await page.locator('#switcher').getByText('Mất Brain').waitFor()
 await page.getByText('Hủy tự nối',{exact:true}).waitFor()
 await page.getByText('Ngắt Brain',{exact:true}).waitFor({timeout:20000})
 assert.deepEqual(await f.evaluate(()=>[calls,runs,stops]),[1,0,1])
 await button.click()
 await page.getByText('Kết nối',{exact:true}).waitFor()
 console.log('PASS station-only button, reuse locked device, stop on drop, no auto-run, manual disconnect')
 }finally{await browser.close()}
})()
