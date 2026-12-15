import robots from './robots.json';
import {designs} from './missions';
export const brushes=['wall','post','crate','disc','line','red','green','blue'] as const;
export type Environment={theme?:'studio'|'park'|'city'|'desert'|'alpine',light?:'day'|'sunset'|'night',density?:3|6|9};
export type Board=Partial<Record<typeof brushes[number],readonly number[]>>&{environment?:Environment,settings?:Record<number,import('./objects.js').Options>,robot?:string,name:string,wall:number[],cp:number[],goal:number};
export const blank:Board={name:'Sa bàn của tôi',wall:[],cp:[],goal:37};
export const presets:Board[]=[...designs,
 {...blank,name:'Luyện đi thẳng',cp:[82,52]},
 {name:'Đường zíc zắc',wall:[79,80,81,82,83,54,55,56,57,58],cp:[99,69,51],goal:21},
 {name:'Vòng qua kho',wall:[76,77,78,79,91,92,93,94,85,86,87,88,100,101,102,103],cp:[115,40,34,109],goal:169}
];
export const point=(i:number)=>({x:7-i%15,z:7-Math.floor(i/15)});
export function blocked(b:Board){
 const reached=new Set([112]),walls=new Set([...b.wall,...b.post||[]]);
 for(const i of reached){
  for(const j of [i-15,i+15,i-1,i+1]){
   if(j>=0&&j<225&&Math.abs(j%15-i%15)<=1&&!walls.has(j))reached.add(j);
  }
 }
 return [...b.cp,...b.disc||[],b.goal].find(i=>!reached.has(i));
}
export function stroke(a:number,b:number){
 const dx=b%15-a%15,dy=Math.floor(b/15)-Math.floor(a/15);
 const steps=Math.max(1,Math.abs(dx),Math.abs(dy));
 return Array.from({length:steps+1},(_,i)=>a+Math.round(i*dx/steps)+15*Math.round(i*dy/steps));
}

export function model(b:Board){
 if(b.robot&&robots.some(r=>r.slug===b.robot))return b.robot;
 if(b.disc?.length)return 'go-super-code-base-2-0';
 return b.line?.length||b.red?.length||b.green?.length||b.blue?.length?'go-code-base-2-0-eye-down':'go-code-base-2-0';
}
export function transform(b:Board,mirror:boolean){
 const remap=(i:number)=>mirror?15*Math.floor(i/15)+14-i%15:15*(i%15)+14-Math.floor(i/15);
 const settings=Object.fromEntries(Object.entries(b.settings||{}).map(([i,o])=>[remap(+i),mirror||!o.depth?o:{...o,size:o.depth,depth:o.size}]));
 return {...b,settings,...Object.fromEntries(brushes.map(k=>[k,b[k]?.map(remap)])),wall:b.wall.map(remap),goal:remap(b.goal),cp:b.cp.map(remap)};
}
