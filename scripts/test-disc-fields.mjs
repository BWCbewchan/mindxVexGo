import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
// Batch fixed physics ticks per frame without changing integration or commands.
const base=process.env.BLOCKY_URL||'http://localhost:3100/blocky/index.html',errors=[];
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 await fs.mkdir('artifacts/blocky',{recursive:true});
 const p=await b.newPage({viewport:{width:1440,height:900}});p.setDefaultTimeout(process.env.TEST_GO?90000:30000);
 p.on('console',e=>{if(e.type()==='error')console.log(e.text().slice(0,450))});p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
 const ids=[process.argv[3]||'go-super-code-base-2-0'];
 const id=ids[0];
 const model=p.waitForResponse(r=>r.url().endsWith('/robot-models/'+id+'.glb'));
 await p.addInitScript(id=>localStorage.setItem('mindx.robocode.body',id),id);
 await p.route('**/App-*.js',async r=>{
  const response=await r.fetch();
  const body=(await response.text())
   .replace('K.group.refreshEye=', 'window.lab=()=>({R,b,q,cn,On,S,group:K.group});K.group.refreshEye=')
   .replace('pr=Math.min(pr+o,cr*6);let s=0;for(;pr>=cr&&s<6;', 'pr=cr*180;let s=0;for(;pr>=cr&&s<180;');
  await r.fulfill({response,body});
 });
 const field=process.argv[2]||'sort',chain=[];
 function drive(mm){chain.push({type:'vex_drive_for',fields:{DIRECTION:mm>0?'FORWARD':'REVERSE',UNIT:'MM'},inputs:{DISTANCE:{shadow:{type:'math_number',fields:{NUM:Math.abs(mm)}}}}})}
 function turn(right){chain.push({type:'vex_turn_for',fields:{DIRECTION:right?'RIGHT':'LEFT'},inputs:{DEGREES:{shadow:{type:'math_number',fields:{NUM:90}}}}})}
 function magnet(MODE){chain.push({type:'vex_energize_magnet',fields:{MODE}})}
 const routes={
  wall:['R',550,'L',800,'L',1100,'R',800,'R',550],
  gates:['L',550,'R',800,'R',1100,'L',800,'L',550],
  line:[600,'R',500,'L',800],
  castle:[1320,-1320,'R',450,'L',1320,-1320,'L',900,'R',1320],
  grid:[600,'R',1000,'L',1000],numbers:[400,'R',600,'L',600],
  art:[400,'R',400,'R',400,'R',400],shape:[800,'R',800,'R',800,'R',800],
  cargo:['R',400,'L',1050,'BOOST',-1050,'L',250,'DROP',500,'R',1050,'BOOST',-1050,'R',250,'DROP'],
  slalom:['R',300,'L',600,'L',600,'R',400,'R',600,'L',600,'L',300]
 };
 routes.shuffle=routes.castle;
 if(routes[field]){
  for(const op of routes[field])if(typeof op==='number')drive(op);else if(op.length===1)turn(op==='R');else magnet(op);
 }else if(field==='maze'){
  for(const [mm,right] of [[477,true],[712,false],[670,false],[420,true]]){drive(mm);drive(-70);turn(right)} drive(590);
 }else{
  const port=field==='port';
  for(let lane=0;lane<3;lane++){
   if(lane){turn(true);drive(port&&lane===2?-1600:800);turn(false)}
   let pos=0;
   for(let i=0;i<3;i++){
    const pickup=(port?[1050,1310,1570]:[750,1150,1550])[i],drop=i?0:70;
    drive(pickup-pos);magnet('BOOST');drive(drop-pickup);if(i){turn(i===1);drive(30)}
    magnet('DROP');
    if(i){drive(-30);turn(i!==1)}
    pos=drop;
   }
   if(pos)drive(-pos);
  }
 }
 const program={blocks:{languageVersion:0,blocks:[{type:'robot_when_started',x:400,y:50,next:chain.reduceRight((next,b)=>({block:{...b,next}}),undefined)}]}};
 await fs.writeFile('artifacts/blocky/'+field+'.json',JSON.stringify(program));
 await p.addInitScript(v=>localStorage.setItem('robocode.workspace.draft',v),JSON.stringify(program));
 await p.goto(base,{waitUntil:'domcontentloaded'});
 assert.equal((await model).status(),200,'GO model served');
 await p.waitForFunction(()=>document.querySelectorAll('canvas').length>0&&!document.querySelector('.app-loading'),null,{polling:2000});
 const sim=p.getByRole('button',{name:/Simulator/}).first();
 if((await sim.getAttribute('aria-pressed'))!=='true')await sim.click();
 const view3d=p.getByRole('button',{name:/3D/}).first();
 if(await view3d.count())await view3d.click();

 await p.waitForFunction(()=>window.lab?.().R.allMagnets.some(m=>m.pole),null,{timeout:12000});
 await p.getByRole('button',{name:'Sân chơi & nhiệm vụ'}).last().click();
 await p.getByText('VR Playground',{exact:true}).last().click();
 const name=routes[field]?await p.evaluate(k=>mxDiscFields.maps.find(m=>m.id==='mx-vr-'+k).name,field):{maze:'Mê cung đĩa',sort:'Di chuyển đĩa',port:'Vận chuyển đĩa'}[field];
 for(let page=0;page<2&&!await p.getByText(name,{exact:true}).count();page++)await p.getByText('›',{exact:true}).last().click();
 await p.getByText(name,{exact:true}).first().click();
 await p.getByText('Vào sân chơi',{exact:true}).click();
 await p.waitForFunction(()=>window.lab?.().group.metricField&&lab().group.cadBoxes?.length);
 if(process.env.TEST_GO){
  await p.locator('details.robot-menu > summary').first().click();
  const chooser=p.waitForEvent('filechooser');await p.locator('.mx-picker [data-id=local-go]').click();
  await (await chooser).setFiles('public/library/reference/go-super-code-base-2-0.json');
  await p.waitForFunction(()=>lab().group.children.some(n=>n.name==='local-go'),null,{timeout:60000});
  console.log('Assembly',await p.evaluate(()=>lab().group.cadPole));
 }
 await p.waitForTimeout(500);
 await p.getByRole('button',{name:/Run/}).first().click();
 await p.waitForTimeout(1300);
 await p.waitForFunction(()=>!lab().On.isRunning,null,{timeout:120000});
 const disks=await p.evaluate(()=>lab().b.filter(o=>o.pushable));
 const text=await p.locator('body').innerText();
 console.log(field,text.slice(-115),await p.evaluate(()=>[lab().q.getPose(),mxVR.sample(lab().b)]),errors);
 assert.deepEqual(errors,[]);
 assert.match(text,/Thử thách đã hoàn thành|Hoàn thành tất cả nhiệm vụ của sân/);
 if(!routes[field]&&field!=='maze'){
  assert.equal(disks.length,9);
  for(const d of disks){
   const x=({blue:.8,red:0,green:-.8})[d.color]-(field==='port'?0:.8);
   assert.ok(Math.abs(d.x-x)<=.132&&Math.abs(d.z)<=.132);
   for(const other of disks)if(other!==d)assert.ok(Math.hypot(other.x-d.x,other.z-d.z)>=.1);
  }
 }
}finally{await b.close()}
