import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
// Drive 260 mm then reverse 160 mm, checking the actual rendered axle.
const base=process.env.BLOCKY_URL||'http://localhost:3100/blocky/index.html',errors=[];
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 await fs.mkdir('artifacts/blocky',{recursive:true});
 const p=await b.newPage({viewport:{width:1440,height:900}});p.setDefaultTimeout(30000);
 p.on('pageerror',e=>errors.push(e.message));
 const ids=[process.argv[2]||'go-super-code-base-2-0'];
 const id=ids[0];
 const model=p.waitForResponse(r=>r.url().endsWith('/robot-models/'+id+'.glb'));
 await p.addInitScript(id=>localStorage.setItem('mindx.robocode.body',id),id);
 await p.route('**/robot-models/picker.js',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace(".catch(()=>controller('rover'))",".catch(e=>console.error(e.stack))").replace('live.add(new WeakRef(group));','window.robot=group;live.add(new WeakRef(group));')})});
 await p.route('**/map-policy-*.js',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('function lt(e,t,n,r,i,a,cadOptics){','function lt(e,t,n,r,i,a,cadOptics){if(cadOptics)window.sampleEye=(targets,pose={x:0,z:0,heading:0})=>lt(pose,targets,n,r,i,a,cadOptics).readings;')})});
 await p.route('**/App-*.js',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('function cr(e,t,n,r)', 'window.probe=cr;function cr(e,t,n,r)').replace('K.group.refreshEye=','window.lab=()=>({R,b,or,q,je,cn,S,ut,probe:()=>window.probe(q.getPose(),R.allMagnets[0],b.find(d=>d.id==="lesson-3-red-disc"),b)});K.group.refreshEye=')})});
 await p.goto(base,{waitUntil:'domcontentloaded'});
 assert.equal((await model).status(),200,'GO model served');
 await p.waitForFunction(()=>document.querySelectorAll('canvas').length>0&&!document.querySelector('.app-loading'),null,{polling:2000});
 const sim=p.getByRole('button',{name:/Simulator/}).first();
 if((await sim.getAttribute('aria-pressed'))!=='true')await sim.click();
 const view3d=p.getByRole('button',{name:/3D/}).first();
 if(await view3d.count())await view3d.click();
 await p.waitForFunction(()=>!!window.sampleEye && !!window.robot?.cadBoxes?.length);



await p.getByRole('button',{name:'Sân chơi & nhiệm vụ'}).last().click();
await p.getByText('Thực hành',{exact:true}).last().click()
await p.getByText(/Đề số 3 ·/).first().click({timeout:2500})
await p.getByText('Vào sân chơi',{exact:true}).click();
await p.waitForTimeout(1750);

const run=await p.evaluate(async()=>{
 const {R,b,q,ut}=lab(),m=R.allMagnets[0];let d=b.find(e=>e.id==='lesson-3-red-disc');
 if(!(m.pole.z>robot.cadOptics[0].z))throw Error('Magnet must lead eye');
 const samples=[];
 async function sample(z,boost,x=0,heading=0){
   Object.assign(q.getPose(),{z,x,heading});
   m.execute(boost);
   await new Promise(r=>setTimeout(r,420));
   const eye=Object.values(lab().cn.readings).find(e=>e.kind==='eye');
   samples.push([eye?.color,m.heldEntityId,d.x,d.z,d.y,ut[b.indexOf(d)].position.y,m.enabled,lab().probe()]);
 }
 await sample(5,true);
 await sample(5.67,false);
 await sample(5.67,true);
 await sample(4,true,-1,Math.PI/2);
 await sample(4,false,-1,Math.PI/2);
 d=b.find(e=>e.id==='lesson-3-blue-disc');
 await sample(5.67,false,-2);
 await sample(5.67,true,-2);
 await sample(4,false,-2);
 return samples;
});
console.log(run,errors);
assert.equal(run[0][1],null);
assert.equal(run[1][0],'red');
assert.equal(run[2][1],'lesson-3-red-disc');
assert.ok(run[2][4]>0 && run[2][5]>run[1][5]);
assert.ok(Math.abs(run[3][3]-4)<.01);
assert.equal(run[4][1],null);
assert.equal(run[4][4],0);
assert.equal(run[5][0],'blue');
assert.equal(run[6][1],'lesson-3-blue-disc');
assert.equal(run[7][4],0);
assert.deepEqual(errors,[]);
}finally{await b.close()}
