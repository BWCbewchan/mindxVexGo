import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
// Drive 260 mm then turn 90 degrees, checking the actual rendered axle.
const base=process.env.BLOCKY_URL||'http://localhost:3100/blocky/index.html',errors=[];
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 await fs.mkdir('artifacts/blocky',{recursive:true});
 const p=await b.newPage({viewport:{width:1440,height:900}});p.setDefaultTimeout(30000);
 p.on('pageerror',e=>errors.push(e.message));
 const ids=process.argv.length>2?process.argv.slice(2):(await Promise.all(['code-base','hero'].map(async name=>JSON.parse(await fs.readFile('public/robot-models/'+name+'.json','utf8'))))).flat().map(m=>m.slug);
 const id=ids[0];
 const model=p.waitForResponse(r=>r.url().endsWith('/robot-models/'+id+'.glb'));
 const n=v=>({shadow:{type:'math_number',fields:{NUM:v}}});
 const program={blocks:{languageVersion:0,blocks:[{type:'robot_when_started',x:420,y:80,next:{block:{type:'vex_drive_for',fields:{DIRECTION:'FORWARD',UNIT:'MM'},inputs:{DISTANCE:n(260)},next:{block:{type:'vex_turn_for',fields:{DIRECTION:'RIGHT'},inputs:{DEGREES:n(90)}}}}}}]}};
 await p.addInitScript(({v,id})=>{try{localStorage.setItem('mindx.robocode.body',id);localStorage.setItem('robocode.workspace.draft',v)}catch{}},{v:JSON.stringify(program),id});
 await p.route('**/robot-models/picker.js',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('live.add(new WeakRef(group));','window.robot=group;live.add(new WeakRef(group));')})});
 await p.goto(base,{waitUntil:'domcontentloaded'});
 assert.equal((await model).status(),200,'GO model served');
 await p.waitForFunction(()=>document.querySelectorAll('canvas').length>0&&!document.querySelector('.app-loading'),null,{polling:2000});
 const sim=p.getByRole('button',{name:/Simulator/}).first();
 if((await sim.getAttribute('aria-pressed'))!=='true')await sim.click();
 const view3d=p.getByRole('button',{name:/3D/}).first();
 if(await view3d.count())await view3d.click();
 await p.waitForFunction(()=>window.robot?.cadBoxes?.length);
 for(const slug of ids){
 if(slug!==id){
   await p.getByRole('button',{name:/Reset/}).first().click();
   await p.waitForFunction(()=>Math.abs(window.robot.rotation.y)<.01);
   await p.locator('.robot-menu summary').first().click();
   await p.locator('[data-id="'+slug+'"]').click();
   await p.waitForFunction(key=>window.robot.children.some(c=>c.name===key),slug);
 }
 await p.getByRole('button',{name:/Run/}).first().click();
 await p.waitForFunction(()=>Math.abs(window.robot.rotation.y)>1.54);
 const result=await p.evaluate(()=>{
   const a=window.robot;
   return {x:a.position.x,z:a.position.z,yaw:a.rotation.y,boxes:a.cadBoxes.length,
     spin:a.getObjectsByProperty('isMesh',true).filter(n=>n.name.startsWith('part-wheel')).map(n=>n.rotation.x)};
 });
 console.log(slug,result.x,result.z,result.yaw);
 assert.ok(Math.abs(result.x)<.01&&Math.abs(result.z-.26)<.01,'axle drift');
 assert.ok(result.spin.length>=3&&result.spin.every(Number.isFinite)&&result.spin.some(v=>Math.abs(v)>.1));
 }
 assert.deepEqual(errors,[]);
 console.log('PASS RoboCode drive and turn');
}finally{await b.close();}
