// The fixture contains metadata from GO Android 4.68.1.63 only. Never execute the APK.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {expected,fields}=require('./go468-palette.fixture.json');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  const errors=[], seen=new Set();
  try {
    const palette={drivetrain:'77b2ff',motion:'a8bcf6',magnet:'a8bcf6',leds:'f18d8d',eye:'73c7ca',
      inertial:'73c7ca',console:'b3adf2',control:'f1ae34',timer:'73c7ca',events:'f2cd16',
      operators:'4ad367',data:'f2a579',more:'df93ad',comments:'c6c6c6'};
    const p=await browser.newPage({viewport:{width:900,height:820},hasTouch:true});
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/controller-bridge.js*',route=>route.fulfill({
      contentType:'application/javascript',
      body:fs.readFileSync('public/controller-bridge.js','utf8').replace('  const workspace = () =>',
        'window.testGO={B,config,controllers}; const workspace = () =>')
    }));
    await p.goto((process.env.HUB_URL||'http://localhost:3100')+'/editor/index.html?brainBay=coach1');
    await p.waitForFunction(()=>window.brainBay?.canvas());
    await p.addStyleTag({path:'public/brain-hub/blocks.css'});
    await p.evaluate(()=>document.documentElement.classList.add('go-modern'));
    for(const [name,devices,groups] of [
      ['empty',[],['inertial']],
      ['devices',[['Motor',[1]],['Magnet',[3]],['LEDBumper',[2]],['Eye',[]]],['motion','magnet','leds','inertial','eye']],
      ['drive',[['Drivetrain',[1,4]],['Motor',[2]],['LEDBumper',[3]],['Eye',[]]],['drivetrain','inertial','motion','leds','eye']],
      ['removed',[],['inertial']]
    ]) {
      await p.evaluate(devices=>{
        const {config}=testGO;
        config.loadDevices([]);
        for(const [type,ports] of devices){
          const device=new config.DeviceObject(type,undefined,true);
          if(ports.length)device.portUpdate(ports);
          device.addBufferedDevice();
        }
        config.forceDeviceUpdate();
      },devices);
      await p.waitForFunction(n=>document.querySelector('.blocklyFlyout [data-id="go_events_when_timer"]') && document.querySelectorAll('.blocklyToolboxCategory').length===n,groups.length+8,{timeout:5000});
      await p.waitForFunction(key=>document.querySelector(".blocklyFlyout [data-id^=go_]").dataset.id===key,expected[groups[0]][0],{timeout:5000});
      await p.waitForFunction(drive=>Boolean(document.querySelector('.blocklyFlyout [data-id="go_sensing_crash"]'))===drive,groups.includes('drivetrain'));
      const result=await p.evaluate(()=>{
        const xml=new DOMParser().parseFromString(testGO.B.Blocks.goToolbox(),'text/xml');
        const data={},defaults={};
        for(const group of xml.querySelectorAll('category')){
          data[group.id]=[...group.querySelectorAll('block')].map(block=>{
            const type=block.getAttribute('type').replace('round468','round');
            defaults[type]=Object.fromEntries([...block.querySelectorAll('field')].map(x=>[x.getAttribute('name'),x.textContent]));
            return type;
          });
        }
        const hex=rgb=>rgb.match(/\d+/g).map(c=>Number(c).toString(16).padStart(2,'0')).join('');
        const icons=[...document.querySelectorAll('.blocklyTreeIcon')].map(e=>hex(getComputedStyle(e).backgroundColor));
        const fills=Object.fromEntries([...document.querySelectorAll('.blocklyFlyout [data-id^="go_"]')].map(e=>[
          e.dataset.id.replace('round468','round'),hex(getComputedStyle(e.querySelector('.blocklyPath')).fill)
        ]));
        const dropdown=getComputedStyle(document.querySelector('.blocklyFlyout .blocklyDropdownRect')).fill;
        return {icons,fills,dropdown,data,defaults,visible:[...document.querySelectorAll('.blocklyFlyout [data-id^="go_"]')].map(e=>e.dataset.id.replace('round468','round'))};
      });
      const order=groups.concat('console','control','timer','events','operators','data','more','comments');
      assert.deepEqual(Object.keys(result.data),order);
      assert.deepEqual(result.icons,order.map(k=>palette[k]));
      assert.equal(result.dropdown,'rgba(255, 255, 255, 0.4)');
      for(const key of order){
        const types=expected[key==='inertial'&&groups.includes('drivetrain')?'inertialDrive':key]||[];
        assert.deepEqual(result.data[key],types,key);
        for(const id of types){
          assert(result.visible.includes(id),'Missing '+id);
          if(fields[id])assert.deepEqual(result.defaults[id],fields[id],id);
          assert.equal(result.fills[id],palette[id==='go_events_when_timer'?'events':key],id);
          seen.add(id);
        }
      }
      if(name==='devices'){
        for(const type of ['go_sensing_bumper','go_motion_spin','go_sensing_eye_detect','go_looks_set_print_color']){
          await p.evaluate(type=>{
            const w=testGO.controllers.getCurrentMainController().blocklyWorkspace;
            const block=w.newBlock(type);
            block.initSvg();block.render();block.moveBy(110,240);
            block.getSvgRoot().id='menu-test';
          },type);
          await p.locator('#menu-test .blocklyEditableText').first().click({timeout:4000});
          const menu=p.locator('.blocklyDropDownDiv:visible').first();
          await menu.waitFor({timeout:3000});
          const actual=await menu.evaluate(el=>{
            const block=getComputedStyle(document.querySelector('#menu-test > .blocklyPath'));
            const popup=getComputedStyle(el);
            return [block.fill,block.stroke,popup.backgroundColor,popup.borderTopColor];
          });
          console.log(type,actual);
          if(type==='go_sensing_bumper')await p.screenshot({path:'tmp/go468-led-menu.png'});
          assert.deepEqual(actual.slice(2),actual.slice(0,2),type);
          await p.evaluate(()=>{
            testGO.B.DropDownDiv.hideWithoutAnimation();
            const w=testGO.controllers.getCurrentMainController().blocklyWorkspace;
            w.getBlockById(document.querySelector('#menu-test').dataset.id).dispose();
          });
        }
      }
      console.log('PASS',name,result.visible.length);
      if(groups.length>1)await p.screenshot({path:'tmp/go468-'+name+'.png'});
    }
    assert.deepEqual(await p.locator('.blocklyFlyoutButton text').allTextContents(),[
      'Make a Variable','Make a Boolean','Make a List','Make a 2D List','Make a Block'
    ]);
    const dynamic=await p.evaluate(()=>{
      const {B,controllers}=testGO;
      const w=controllers.getCurrentMainController().blocklyWorkspace;
      const initial=w.getVariablesOfType('').length;
      w.createVariable('score','');
      w.createVariable('ready',B.BOOL_VARIABLE_TYPE);
      const entries=B.VariablesTyped.flyoutCategory(w).filter(n=>n.tagName.toLowerCase()==='block').map(n=>n.getAttribute('type'));
      return {initial,entries};
    });
    assert.deepEqual(dynamic.entries,[...Array(dynamic.initial+1).fill('go_variables_variable'),'go_variables_set_variable','go_variables_change_variable',
      'go_variables_boolean_variable','go_variables_set_boolean_variable']);
    console.log('PASS dynamic variables and creation buttons');
    assert.equal(seen.size,88);
    assert.deepEqual(errors,[]);
    console.log('PASS',seen.size,'unique blocks,',Object.keys(fields).length,'default sets');
  }finally{await browser.close()}
})();
