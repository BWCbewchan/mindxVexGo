import fs from 'node:fs/promises';
import * as THREE from 'three';
const source=JSON.parse(await fs.readFile('artifacts/vexgo-scout/assembly.json','utf8'));
const C=new THREE.Matrix4().set(1,0,0,0,0,0,1,0,0,-1,0,0,0,0,0,1);
const parts=source.parts.map((p,i)=>{
 const r=p.rotation;
 const R=new THREE.Matrix4().set(...r[0],0,...r[1],0,...r[2],0,0,0,0,1);
 const e=new THREE.Euler().setFromRotationMatrix(C.clone().multiply(R).multiply(C.clone().invert()),'XYZ');
 return {id:`scout-${i+1}`,sku:p.sku,label:p.name,position:new THREE.Vector3(...p.translation_mm).applyMatrix4(C).toArray(),rotation:[e.x,e.y,e.z].map(THREE.MathUtils.radToDeg)};
});
const groups=[
 ['Side plates','Đặt hai tấm bên song song.',p=>p.label.includes('side plate')],
 ['Cross beams and brackets','Ghép thanh ngang, giá đỡ và chốt của khung.',p=>/cross beam|shelf|bracket/.test(p.label)],
 ['Motors','Lắp hai motor và các chốt giữ motor.',p=>p.label.includes('motor')],
 ['Drive shafts','Lắp trục truyền động.',p=>p.label.includes('drive shaft')],
 ['Four wheels','Lắp bánh chủ động, bánh tự do, vòng chặn và chốt bánh.',p=>/wheel|shaft collar/.test(p.label)],
 ['Battery','Đặt pin giữa khung; kiểm tra cách giữ pin và đi dây khi lắp thật.',p=>p.label==='Battery'],
 ['Brain mounting pins','Lắp chốt đỡ Brain.',p=>p.label.includes('Brain mount pin')],
 ['Brain and final review','Đặt Brain trên khung. Kiểm tra chốt, độ khít, độ cân bằng và đường đi dây trước khi lắp thật.',p=>p.label==='Brain']
];
const included=new Set(),steps=[];
for(const [title,note,test] of groups){for(const p of parts)if(test(p))included.add(p.id);steps.push({title,note,parts:parts.filter(p=>included.has(p.id)),camera:{position:[.42,.30,.42],target:[0,.05,0]}});}
if(included.size!==parts.length)throw Error('Missing assembly step');
const project={version:1,title:'mindX Scout · Four-wheel rover',parts,steps};
await fs.writeFile('artifacts/assembly-scout/mindX Scout.assembly.json',JSON.stringify(project,null,2),'utf8');
console.log(`${parts.length} original CAD pieces; ${steps.length} editable assembly steps.`);
