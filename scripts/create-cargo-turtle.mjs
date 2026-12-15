import fs from 'node:fs/promises';
const scout=JSON.parse(await fs.readFile('artifacts/assembly-scout/mindX Scout.assembly.json','utf8'));
// Powered cargo vehicle: preserve the original motor mounting and battery supports.
const parts=scout.parts.filter(p=>!p.label.includes('Brain')).map(p=>({...p,id:`cargo-${p.id}`}));
const add=(sku,label,position,rotation=[0,0,0])=>parts.push({id:`cargo-extra-${parts.length}`,sku,label,position,rotation});
// Original side plates lie in CAD XY; the library converts them to XZ.
// Two flat plates form a deck; their width ends meet at the vehicle centreline.
// Battery occupies the chassis centre. Lift the cargo deck clear of its housing.
add('228-2500-042','Cargo deck left',[0,100,-25.4]);
add('228-2500-042','Cargo deck right',[0,100,25.4]);
for(const side of [-1,1])for(const x of [-19.05,19.05])add('228-2500-001',`Cargo rail ${side} ${x}`,[x,109.3,side*47.75],[90,0,0]);
const originalBrain=scout.parts.find(p=>p.label==='Brain');
parts.push({...originalBrain,id:'cargo-brain',label:'Brain · visible on cargo deck',position:[0,113,0]});
// Gray wheels retain their square shafts and 143 collars; blue wheels use pins.
const groups=[
 ['Rolling chassis','Lắp khung và các thanh giằng.',p=>!(/wheel|deck|rail|motor|Brain|Battery/.test(p.label))],
 ['Motors and battery','Lắp 2 motor và pin vào khung. Kiểm tra đường đi dây và cố định pin.',p=>/motor|Battery/.test(p.label)],
 ['Four wheels','Lắp bánh truyền động vào trục motor, bánh xanh vào chốt.',p=>p.label.includes('wheel')],
 ['Cargo deck','Lắp hai tấm làm sàn hàng. Cần kiểm chứng và bổ sung chốt gá sàn khi lắp thật.',p=>p.label.includes('deck')],
 ['Cargo side rails','Thêm thành đỏ cho sàn hàng. Đây là bố trí ý tưởng; cần chọn khớp nối và chốt gá thành khi lắp thật.',p=>p.label.includes('rail')],
 ['Brain','Brain nằm trên sàn để dễ thấy và thao tác. Nối motor vào Brain và pin vào cổng nguồn khi lắp thật. Chưa mô phỏng dây điện hoặc hoàn thiện giá đỡ sàn.',p=>p.label.includes('Brain')]
];
const used=new Set(),steps=[];
for(const [title,note,test] of groups){parts.filter(test).forEach(p=>used.add(p.id));steps.push({title,note,parts:parts.filter(p=>used.has(p.id)),camera:{position:[.32,.27,.32],target:[0,.05,0]}});}
if(used.size!==parts.length)throw Error('Unassigned parts');
const inventory=JSON.parse(await fs.readFile('artifacts/assembly-scout/kit-269-6911-used-parts.json','utf8'));
const counts=new Map();for(const p of parts)counts.set(p.sku,(counts.get(p.sku)||0)+1);
for(const [sku,n] of counts){if(!inventory.parts[sku])throw Error(`Unverified kit part ${sku}`);if(n>inventory.parts[sku].quantity)throw Error(`${sku}: ${n} exceeds one kit (${inventory.parts[sku].quantity})`);}
const rows=[...counts].map(([sku,n])=>`| ${sku} | ${inventory.parts[sku].name} | ${n} | ${inventory.parts[sku].quantity} | ${inventory.parts[sku].quantity-n} |`);
await fs.writeFile('artifacts/assembly-scout/Cargo Turtle-kit-check.md',`# Cargo Turtle · One kit quantity check\n\nSource: ${inventory.source}\n\nCAD IDs are matched to the named kit pieces using original shape and color. The 1383 CAD wheel includes a gray wheel and tire: each instance consumes one of each. Counts apply to one model at a time, including its cumulative step snapshots, not the sum of snapshots.\n\n| CAD ID | Part | Used | One kit | Remaining |\n|---|---|---:|---:|---:|\n${rows.join('\n')}\n\nPASS: all modeled pieces are within one kit. Deck and rail fastening is still a concept; this inventory check does not certify mechanical fit or a complete physical fastening plan.\n`,'utf8');
await fs.writeFile('artifacts/assembly-scout/Cargo Turtle.assembly.json',JSON.stringify({version:1,title:'Cargo Turtle · Powered cargo concept',parts,steps},null,2),'utf8');
console.log(`${parts.length} CAD pieces; powered cargo concept.`);
