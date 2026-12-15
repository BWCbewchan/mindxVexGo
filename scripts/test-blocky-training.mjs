import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
// RoboCode lists the /training fields in a "Training mindX" group and opens one as a 3D map.
const base=process.env.BLOCKY_URL||'http://localhost:3131/blocky/index.html',errors=[];
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 await fs.mkdir('artifacts/blocky',{recursive:true});
 const p=await b.newPage({viewport:{width:1440,height:900}});p.setDefaultTimeout(25000);
 p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
 await p.route('**/map-policy-*.js',async route=>{
  const response=await route.fetch();
  await route.fulfill({response,body:(await response.text()).replace('sr.push(...ar());','window.trainingFields=ar();sr.push(...window.trainingFields);')});
 });
 await p.goto(base,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(()=>document.querySelectorAll('canvas').length>0&&!document.querySelector('.app-loading'),null,{polling:2000});
 const sim=p.getByRole('button',{name:/Simulator/}).first();
 if(await sim.getAttribute('aria-pressed')!=='true')await sim.click();
 await p.getByRole('button',{name:'Sân chơi & nhiệm vụ'}).last().click();
 const group=p.locator('.mission-world[data-world="training"]');
 await group.waitFor();
 assert.match(await group.innerText(),/Training mindX[\s\S]*84 sân/);
 const bounds=await p.evaluate(()=>trainingFields.map(field=>{
  const frame=mxTrainingFrame(field.objects);
  return [frame.x,frame.z,frame.width,frame.depth];
 }));
 assert.equal(bounds.length,84);
 globalThis.window={};
 await import('../public/robot-models/training-frame.js');
 const {PerspectiveCamera,Vector3}=await import('three');
 for(const [x,z,width,depth] of bounds){
  const frame=window.mxTrainingFrame([-1,1,-1,1].map((k,i)=>({id:'training-border-'+i,x:x+k*(width-.3)/2,z,width:.3,depth,height:.6})));
  for(const aspect of [.5,1,1.6,2]){
   const camera=new PerspectiveCamera(42,aspect,.1,100),controls={target:new Vector3()};
   frame.fit(camera,controls);camera.lookAt(controls.target);camera.updateMatrixWorld();
   for(const dx of [-width/2,width/2])for(const dz of [-depth/2,depth/2])for(const y of [0,1.2]){
    const v=new Vector3(x+dx,y,z+dz).project(camera);
    assert.ok(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<1);
   }
  }
 }
 await group.click();
 assert.equal((await p.locator('.mission-map-count').innerText()).trim(),'84 sân');
 await p.screenshot({path:'artifacts/blocky/training-library.png'});
 await p.getByRole('button',{name:/Training 02 · Around the corner/}).click();
 await p.getByRole('button',{name:'Vào sân chơi'}).click();
 await p.waitForFunction(()=>!document.querySelector('.mission-library'),null,{polling:500});
 await p.waitForTimeout(2500);
 await p.screenshot({path:'artifacts/blocky/training-map.png'});
 const view3d=p.getByRole('button',{name:/3D/}).first();
 if(await view3d.count()){await view3d.click();await p.waitForTimeout(2500);await p.screenshot({path:'artifacts/blocky/training-3d.png'});}
 assert.deepEqual(errors,[]);
 console.log('PASS RoboCode Training mindX 3D maps');
}finally{await b.close();}
