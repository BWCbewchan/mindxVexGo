import fs from 'node:fs/promises';
const original=JSON.parse(await fs.readFile('artifacts/assembly-scout/mindX Scout.assembly.json','utf8'));
const inventory=JSON.parse(await fs.readFile('artifacts/assembly-scout/kit-269-6911-used-parts.json','utf8'));
// Rebuild from the seated chassis layout, without Cargo Turtle's raised cargo deck.
const parts=original.parts.map(p=>({...p,id:`rebuilt-${p.id}`}));
const counts=new Map();for(const p of parts)counts.set(p.sku,(counts.get(p.sku)||0)+1);
for(const [sku,n] of counts)if(!inventory.parts[sku]||n>inventory.parts[sku].quantity)throw Error(`One-kit limit failed: ${sku}`);
const steps=original.steps.map(s=>({...s,parts:s.parts.map(p=>({...p,id:`rebuilt-${p.id}`}))}));
const project={version:1,title:'Rebuilt Rover · One VEX GO kit',parts,steps};
await fs.writeFile('artifacts/assembly-scout/Rebuilt Rover.assembly.json',JSON.stringify(project,null,2),'utf8');
await fs.writeFile('artifacts/assembly-scout/Rebuilt Rover-kit-check.md',`# Rebuilt Rover\n\nSource: ${inventory.source}\n\nOne-kit count check passed for all ${parts.length} CAD instances. 1383 consumes one gray wheel and one tire per instance. No raised cargo deck is included.\n\n| CAD ID | Part | Used | Available |\n|---|---|---:|---:|\n${[...counts].map(([sku,n])=>`| ${sku} | ${inventory.parts[sku].name} | ${n} | ${inventory.parts[sku].quantity} |`).join('\n')}\n\nOriginal CAD geometry, including rigid reference cables, is retained. Cable routing, battery retention and physical joints still require inspection on the real kit.\n`,'utf8');
console.log(`Rebuilt ${parts.length} pieces; ${steps.length} stages; kit quantity checks passed.`);
