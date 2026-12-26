const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 const p=await browser.newPage();
 await p.route('**/controller-bridge.js*',async route=>{const r=await route.fetch();await route.fulfill({response:r,body:(await r.text()).replace('const requireModule = window.__vexStudioRequire','const requireModule = window.testRequire = window.__vexStudioRequire')})});
 await p.goto('http://localhost:3100/editor/index.html?brainBay=1');
 await p.waitForFunction(()=>window.brainBay);
 const result=await p.evaluate(async()=>{
 const req=window.testRequire,api=req('./src/HardwareInterface/HWInterface.ts'),hw=await api.getInterface();
 const cfg=req('./src/RobotConfiguration/Manager/RobotConfigManager.ts');
 const js=req('./src/jsinterpreter/vexcodejsinterpreter.ts').JSInterpreter;
 const go=req('./src/HardwareInterface/controllers/VEXGOController.ts').goController;
 let runs=0;
 js.run=()=>runs++;
 hw.getConnectionState=()=>api.BrainConnectionState.Connected;
 const data=JSON.parse(brainBay.draft());
 data.rconfig=[{deviceType:cfg.getDefaultGODeviceTypes().find(t=>t.class==='smartdrive').name,name:'drivetrain',port:[2,3],setting:{direction:'fwd'}}];
 cfg.loadDevices(data.rconfig);data.rconfig=JSON.parse(JSON.stringify(cfg.getRCSaveData()));cfg.loadDevices([]);
 const editor={draft:()=>JSON.stringify(data),compileShared:()=>({code:'var x=1;',names:[]})};
 go._configController.resolveWhenSafeToSendCommands=async()=>{};
 try{await brainBay.runShared(editor)}catch(e){return [e.message,JSON.stringify(cfg.getRCSaveData())]}
 try{await brainBay.runShared(editor,()=>true,async()=>false);return 'cancel ignored'}catch(e){if(!e.message.includes('Lượt chạy'))throw e}
 const attempt=brainBay.runShared(editor);
 brainBay.stop();
 try{await attempt;return 'stop ignored'}catch{}
 return [runs,cfg.currentConfiguration[0].port];
 });
 console.log(result);assert.deepEqual(result,[1,[2,3]]);
 }finally{await browser.close()}
})();
