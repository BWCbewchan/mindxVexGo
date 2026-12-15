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
 const ids=['go-code-base-2-0-eye-down'];
 const id=ids[0];
 const model=p.waitForResponse(r=>r.url().endsWith('/robot-models/'+id+'.glb'));
 await p.addInitScript(id=>localStorage.setItem('mindx.robocode.body',id),id);
 await p.route('**/robot-models/picker.js',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace(".catch(()=>controller('rover'))",".catch(e=>console.error(e.stack))").replace('live.add(new WeakRef(group));','window.robot=group;live.add(new WeakRef(group));')})});
 await p.route('**/map-policy-*.js',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('function lt(e,t,n,r,i,a,cadOptics){','function lt(e,t,n,r,i,a,cadOptics){if(cadOptics)window.sampleEye=(targets,pose={x:0,z:0,heading:0})=>lt(pose,targets,n,r,i,a,cadOptics).readings;')})});
 await p.goto(base,{waitUntil:'domcontentloaded'});
 assert.equal((await model).status(),200,'GO model served');
 await p.waitForFunction(()=>document.querySelectorAll('canvas').length>0&&!document.querySelector('.app-loading'),null,{polling:2000});
 const sim=p.getByRole('button',{name:/Simulator/}).first();
 if((await sim.getAttribute('aria-pressed'))!=='true')await sim.click();
 const view3d=p.getByRole('button',{name:/3D/}).first();
 if(await view3d.count())await view3d.click();
 await p.waitForFunction(()=>!!window.sampleEye && !!window.robot?.cadBoxes?.length);


 const rows=await p.evaluate(async()=>{
  const out=[];
  for(const key of ['go-code-base-2-0-eye-down','go-code-base-2-0-eye-forward','go-super-code-base-2-0','vex-go-super-code-base','go-competition-base-2-0-claw','go-competition-advanced','go-competition-base','go-competition-base-claw','go-competition-base-2-0','go-competition-advanced-2-0','go-code-base-eye-down','go-code-base-eye-forward','go-code-base-eye-electromagnet','go-super-code-base','go-shuttle']){
   await robot.swapMindxBody(key);
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const eye=robot.cadOptics[0];
   const read=t=>Object.values(window.sampleEye(t)).find(v=>v.kind==='eye');
   const beams=robot.children.filter(n=>n.name==='EyeBeam');
   if(beams.length!==Number(!!eye))throw Error('Incorrect beam count '+key);
   if(eye){
    const beam=beams[0],axis=eye.direction.clone().set(0,0,1).applyQuaternion(beam.quaternion);
    // Check the rendered face independently of the metadata used for sensing.
    const body=robot.getObjectByName(key);
    body.updateMatrixWorld(true);
    const plane=eye.origin.clone(),center=eye.origin.clone().set(0,0,0);
    let count=0;
    body.traverse(node=>{
      if(node.material?.color?.getHexString()!=='cbd2ef')return;
      const pos=node.geometry.attributes.position;
      for(let j=0;j<pos.count;j++){
        plane.fromBufferAttribute(pos,j).applyMatrix4(node.matrixWorld);
        robot.worldToLocal(plane).sub(beam.position).divideScalar(eye.scale);
        if(plane.length()>.018)continue;
        if(Math.abs(plane.dot(axis))>.0007)throw Error('Beam not perpendicular '+key);
        center.add(plane);
        count++;
      }
    });
    if(!count||center.length()/count>.007)throw Error('Beam off the lens '+key);
    if(!beam.visible||axis.dot(eye.direction)<.99999||beam.position.distanceTo(eye.origin)>1e-6||
       !beam.material.transparent||beam.scale.z>.04*eye.scale)throw Error('Incorrect beam '+key);
   }
   if(!eye){out.push([key,read([])?.detected]);continue}
   const target=d=>({shape:'sphere',x:eye.x+eye.direction.x*d*eye.scale/1000,y:eye.y+eye.direction.y*d*eye.scale/1000-.003,z:eye.z+eye.direction.z*d*eye.scale/1000,width:.006,depth:.006,height:.006,color:'red'});
   out.push([key,read([target(15)])?.color,read([{...target(15),x:eye.x+.05}])?.color,read([target(45)])?.color,read([])?.distanceMm,eye.direction.y]);
  }
  return out;
 });
 console.log(rows,errors);
 for(const [,hit,miss,far] of rows.slice(0,-1)){assert.equal(hit,'red');assert.notEqual(miss,'red');assert.notEqual(far,'red')}
 assert.ok(rows[0][4]>17 && rows[0][4]<19);
 assert.equal(rows[1][4],null);
 assert.ok(rows[2][4]>30 && rows[2][4]<32);
 assert.equal(rows[3][4],null);
 assert.equal(rows.at(-1)[1],false);
 assert.deepEqual(errors,[]);
}finally{await b.close()}
