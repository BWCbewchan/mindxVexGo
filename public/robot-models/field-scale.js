// One floor cell is 200 mm on every challenge field.
// World geometry stays as authored (1 world unit used to be read as 1000 mm);
// only the millimetre conversion and the printed grid depend on the field.
(()=>{
 const wide=['two-motor-magnet-lesson-3','two-motor-magnet-lesson-3a','two-motor-led-lesson-4'];
 let current=1000;
 // Millimetres represented by one world unit.
 function mm(map){
  const id=map?.id;
  if(!id||id.startsWith('mx-')||['sandbox','football-08','vietnam-city'].includes(id))return 1000;
  if(id.startsWith('training-'))return 75; // The 2D source fields are drawn at 40/3 units per metre.
  return wide.includes(id)?100:200;
 }
 // Grid lines in world units. Only whole cells are drawn, and the robot
 // starts in the middle of a cell. Training grids follow the field edge.
 function lines(map,frame=window.mxTrainingFrame(map?.objects||[])){
  if(!map||map.practice||mm(map)===1000)return null;
  const step=200/mm(map),range=(a,b)=>Array.from({length:Math.round((b-a)/step)+1},(_,i)=>a+i*step);
  if(frame){
   const wall=.3,w=frame.width/2-wall,d=frame.depth/2-wall;
   return {xs:range(frame.x-w,frame.x+w),zs:range(frame.z-d,frame.z+d)};
  }
  const walls=map.objects.filter(o=>!o.surface&&Math.max(o.width,o.depth)>=16);
  const edge=map.arenaSize?map.arenaSize/2:Math.max(8,...walls.flatMap(o=>[Math.abs(o.x),Math.abs(o.z)]));
  const half=Math.floor(edge-.15-step/2)+step/2;
  return {xs:range(-half,half),zs:range(-half,half)};
 }
 function grid(Grid,map,frame){
  const g=lines(map,frame);
  if(!g)return null;
  const {xs,zs}=g,segments=[];
  for(const x of xs)segments.push([x,zs[0],x,zs.at(-1)]);
  for(const z of zs)segments.push([xs[0],z,xs.at(-1),z]);
  const mesh=new Grid(1,Math.ceil(segments.length/2)-1,0xa9bdd3,0xa9bdd3),pos=mesh.geometry.attributes.position;
  for(let i=0;i<pos.count/2;i++){
   const [x,z,X,Z]=segments[Math.min(i,segments.length-1)];
   pos.setXYZ(i*2,x,.001,z);pos.setXYZ(i*2+1,X,.001,Z);
  }
  pos.needsUpdate=true;mesh.geometry.computeBoundingSphere();mesh.name='FieldGrid';
  return mesh;
 }
 const text={
  'maze-slalom':[['khoảng 2 m','khoảng 400 mm']],
  'maze-grand':[['Sân 28 × 28 m','Sân 5600 × 5600 mm']],
  'line-capsule':[['line đen rộng 200 mm','line đen rộng 40 mm']],
  'metal-retrieval':[['vòng hút 300 mm','vòng hút 60 mm']],
  'two-motor-magnet-lesson-3':[['mỗi ô 2 m','mỗi ô 200 mm']],
  'two-motor-magnet-lesson-3a':[['mỗi ô 2 m','mỗi ô 200 mm']],
  'two-motor-led-lesson-4':[['một ô lưới = 2000 mm','một ô lưới = 200 mm'],['mỗi ô 2 m','mỗi ô 200 mm']],
  'forest-maze':[['rừng 36 × 36 m','rừng 7200 × 7200 mm'],['cách xe 4.000 mm','cách xe 800 mm'],['cách nhau 4.000 mm','cách nhau 800 mm']]
 };
 // Markers that used to sit on a line or a quarter cell.
 const points={straight:[[0,2],[0,4],[0,6]],corner:[[0,2],[3,2],[3,4]]};
 function apply(maps){
  maps.forEach((map,i)=>{
   let {description,checkpoints,goal}=map;
   for(const [from,to] of text[map.id]||[]){
    if(!description.includes(from))console.warn('Review field text',map.id,from);
    description=description.replace(from,to);
   }
   if(map.id.startsWith('training-'))description=description.replace(/ Sa bàn 2D của Training mindX dựng thành sân 3D.*?\((\d+ × \d+ mm) → [^)]*\)\./,' Sân $1, mỗi ô 200 mm.');
   const moved=points[map.id];
   if(moved){
    checkpoints=checkpoints.map((p,n)=>({...p,x:moved[n][0],z:moved[n][1]}));
    goal={...goal,x:moved.at(-1)[0],z:moved.at(-1)[1]};
   }
   maps[i]={...map,description,checkpoints,goal};
  });
 }
 // Slide programs saved before the 200 mm grid counted 1000 mm per world unit.
 // Rewrites their lengths once; `grid:200` marks a converted program.
 const reads=['vex_distance','vex_iq_distance_object','robot_distance'];
 function convert(json,id){
  const k=mm({id})/1000;
  let state;
  try{state=JSON.parse(json)}catch{return json}
  if(!state||typeof state!=='object'||state.grid===200)return json;
  const blocks=state.blocks?.blocks,only=blocks?.length===1&&blocks[0].next?.block;
  // The "Tiến 200 mm" sample is named after its length, now exactly one cell.
  const sample=only&&only.type==='vex_drive_for'&&!only.next&&only.fields?.UNIT!=='INCHES'&&!only.inputs?.DISTANCE?.block&&Number(only.inputs?.DISTANCE?.shadow?.fields?.NUM)===200;
  function scale(slot){
   const b=slot?.block||slot?.shadow;
   if(!b||reads.includes(b.type))return;
   if(b.type==='math_number'){b.fields.NUM=Math.round(Number(b.fields.NUM)*k*1000)/1000;return}
   if(b.type==='math_arithmetic'&&['ADD','MINUS'].includes(b.fields?.OP)){scale(b.inputs?.A);scale(b.inputs?.B);return}
   if(reads.some(t=>JSON.stringify(b).includes('"'+t+'"')))return;
   slot.block={type:'math_arithmetic',fields:{OP:'MULTIPLY'},inputs:{A:{block:b},B:{shadow:{type:'math_number',fields:{NUM:k}}}}};
  }
  function walk(node){
   if(!node||typeof node!=='object')return;
   Object.values(node).forEach(walk);
   if(node.type==='vex_drive_for'||node.type==='robot_drive')scale(node.inputs?.DISTANCE);
   if(node.type==='logic_compare'){
    const {A,B}=node.inputs||{},isRead=s=>reads.includes(s?.block?.type);
    if(isRead(A)&&!isRead(B))scale(B);
    if(isRead(B)&&!isRead(A))scale(A);
   }
  }
  if(k!==1&&!sample)walk(blocks);
  state.grid=200;
  return JSON.stringify(state);
 }
 window.mxField={mm,lines,grid,apply,use:map=>current=mm(map),get current(){return current},step:()=>200,convert};
})();
