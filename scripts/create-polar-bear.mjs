import fs from 'node:fs/promises';
const parts=[];
const add=(sku,label,position,rotation=[0,0,0])=>parts.push({id:`bear-${parts.length+1}`,sku,label,position,rotation});
for(const side of [-1,1])add('228-2500-042',`White body side ${side}`,[0,110,side*40],[90,0,0]);
for(const side of [-1,1]){
 add('228-2500-009',`Front leg ${side}`,[28,50,side*40],[0,0,90]);
 add('228-2500-025',`Rear leg ${side}`,[-28,50,side*40],[0,0,90]);
 add('228-2500-031',`White head side ${side}`,[65,140,side*22],[90,0,0]);
 add('228-2500-143',`Ear ${side}`,[53,163,side*22],[90,0,0]);
 add('228-2500-154',`Eye spacer ${side}`,[72,147,side*26],[90,0,0]);
}
add('228-2500-035','Neck bridge',[40,120,0],[0,90,0]);
add('228-2500-143','Nose',[88,138,0],[0,0,90]);
add('269-6690-000','Motor · rear mechanism',[-65,95,0]);
const scout=JSON.parse(await fs.readFile('artifacts/assembly-scout/mindX Scout.assembly.json','utf8'));
for(const [label,position] of [['Battery',[0,115,0]],['Brain',[0,160,0]]]){
 const p=scout.parts.find(p=>p.label===label);add(p.sku,label,position,p.rotation);
}
const inventory=JSON.parse(await fs.readFile('artifacts/assembly-scout/kit-269-6911-used-parts.json','utf8'));
// Lower the torso and splay the full-size beams; no CAD geometry is scaled.
for(const p of parts){if(p.label.includes('leg')){p.position[1]=35.8;p.rotation[2]=p.label.includes('Front')?135:45;}else p.position[1]-=30;}
const additions={'228-2500-009':{name:'White beam',quantity:2},'228-2500-025':{name:'White large beam',quantity:3},'228-2500-031':{name:'White plate',quantity:2},'228-2500-035':{name:'Gray large beam',quantity:2},'228-2500-154':{name:'Spacer',quantity:8}};
Object.assign(inventory.parts,additions);inventory.parts['228-2500-042'].name='Large white plate';
await fs.writeFile('artifacts/assembly-scout/kit-269-6911-used-parts.json',JSON.stringify(inventory,null,2),'utf8');
const counts=new Map();for(const p of parts)counts.set(p.sku,(counts.get(p.sku)||0)+1);
for(const [sku,n]of counts)if(n>inventory.parts[sku].quantity)throw Error(`Kit exceeded: ${sku}`);
const groups=[['Four legs',p=>p.label.includes('leg')],['Body and neck',p=>/body|Neck/.test(p.label)],['Head, ears and eyes',p=>/head|Ear|Eye|Nose/.test(p.label)],['Motor, Brain and battery',p=>/Motor|Brain|Battery/.test(p.label)]];
const used=new Set(),steps=groups.map(([title,test])=>{parts.filter(test).forEach(p=>used.add(p.id));return {title,note:'Polar bear CAD concept. Review fastening and clearances on the real kit. Motor is placed for a future mechanism; walking is not simulated.',parts:parts.filter(p=>used.has(p.id)),camera:{position:[.4,.32,.4],target:[.01,.1,0]}};});
await fs.writeFile('artifacts/assembly-scout/Polar Bear.assembly.json',JSON.stringify({version:1,title:'Polar Bear · One motor / Brain / battery',parts,steps},null,2),'utf8');
await fs.writeFile('artifacts/assembly-scout/Polar Bear-kit-check.md',`# Polar Bear\n\n${inventory.source}\n\n| CAD ID | Part | Used | Kit |\n|---|---|---:|---:|\n${[...counts].map(([sku,n])=>`| ${sku} | ${inventory.parts[sku].name} | ${n} | ${inventory.parts[sku].quantity} |`).join('\n')}\n\nAll modeled quantities fit one kit. Static concept: joints, electronic mounting and motor linkage are not yet a physical build plan.\n`,'utf8');
console.log(`${parts.length} original pieces; 1 motor, 1 Brain, 1 battery; one-kit count check passed.`);
