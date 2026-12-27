// MindX routes in mm relative to the starting axle. Positive x is left.
(()=>{
 const {maps,steps,templates}=window.mxDiscFields;
 const catalog=[
 ['wall','Mê cung tường','Wall Maze',128,-875,'Vòng qua cửa bên phải, rồi cửa bên trái để đến ô xanh.'],
 ['gates','Cửa đổi hướng','Dynamic Wall Maze',130,-900,'Hai cửa đổi bên sau mỗi lần đặt lại. Đi qua cả hai và đến ô xanh.'],
 ['line','Theo vạch đen','Line Detector',0,-800,'Dùng mắt hướng xuống theo vạch đen, qua hai góc và dừng ở ô xanh.'],
 ['castle','Giải phóng quảng trường','Castle Crasher',0,-800,'Đẩy ba khối đỏ, mỗi khối cách vị trí ban đầu ít nhất 160 mm.'],
 ['shuffle','Tháp đổi vị trí','Dynamic Castle Crasher',0,-800,'Đẩy cả ba khối đỏ ít nhất 160 mm. Vị trí thay đổi sau mỗi lần đặt lại.'],
 ['grid','Lưới tọa độ','Grid Map',-900,-900,'Mỗi ô 200 mm. Qua mốc vàng, đến mốc xanh dương rồi về ô xanh lá.'],
 ['numbers','Ô số','Number Grid Map',-900,-900,'Đi qua các ô 21 → 24 → 54 theo thứ tự.'],
 ['art','Bút vẽ tự do','Art Canvas',0,0,'Robot tự vẽ khi di chuyển. Tạo một nét khép kín dài tối thiểu 1 m rồi trở về tâm.'],
 ['shape','Vẽ theo mẫu','Shape Tracer',-400,-400,'Vẽ hình vuông cạnh 800 mm theo đường đen, đi thẳng trước rồi rẽ phải.'],
 ['cargo','Thi đấu · Kho hàng','GO Cargo',0,-800,'Dùng nam châm đưa hai kiện kim loại vào vùng xanh ở giữa, cách nhau ít nhất 100 mm.'],
 ['slalom','Thi đấu · Đường đua','GO Slalom',0,-800,'Qua ba cổng vàng xen kẽ rồi về đích xanh.']
 ];
 for(const [key,name,en,x0,y0,goal] of catalog){
  const id='mx-vr-'+key,objects=[],tasks=[],cargo=key==='cargo',art=['art','shape'].includes(key);
  const add=(x,z,w,d,h,color,props={})=>objects.push({id:id+'-'+objects.length,x:x/1000,z:z/1000,width:w/1000,depth:d/1000,height:h/1000,color,...props});
  const paint=(x,z,w,d,c='black',y=.001)=>add(x,z,w,d,1,c,{surface:true,y});
  const visit=(x,z,label,color='green',size=150)=>{
   if(color)paint(x,z,size,size,color,.003);
   tasks.push({title:label,detail:goal,matches:e=>Math.hypot(e.robotPosition.x-x/1000,e.robotPosition.z-z/1000)<size/2000});
  };
  const X=x0,Z=-y0;
  paint(X,Z,2000,2000,'white',0);
  // Same 200 mm floor grid as the other fields; Eye sensors ignore decoration.
  if(key!=='grid'&&key!=='numbers')for(let i=-800;i<=800;i+=200){
   add(X+i,Z,2,2000,1,'black',{surface:true,y:.0005,role:'decoration'});add(X,Z+i,2000,2,1,'black',{surface:true,y:.0005,role:'decoration'});
  }
  for(const s of [-1,1]){
   add(X+s*1010,Z,20,2040,90,'black');add(X,Z+s*1010,2000,20,90,'black');
  }
  if(key==='wall'||key==='gates'){
   for(const s of [-1,1])add(s*340,s===1?540:1110,1320,50,95,'black');
   visit(0,1600,'Đến đích');
  }else if(key==='line'){
   paint(0,300,48,648);paint(-250,600,500,48);paint(-500,1000,48,848);
   visit(0,600,'Góc thứ nhất',null);visit(-500,600,'Góc thứ hai',null);visit(-500,1400,'Đến đích');
  }else if(key==='castle'||key==='shuffle'){
   for(const x of [-450,0,450]){
    add(x,820,118,118,130,'red',{pushable:true,material:'wood'});
    paint(x,820,156,156,'yellow');
   }
   for(let n=1;n<=3;n++)tasks.push({title:'Di chuyển '+n+'/3 khối',detail:goal,matches:e=>e.movedBlocks>=n});
  }else if(key==='grid'||key==='numbers'){
   for(let i=-800;i<=800;i+=200){paint(X+i,Z,3,2000);paint(X,Z+i,2000,3)}
   const numbers=key==='numbers';
   for(const [index,n] of (numbers?[21,24,54]:[31,36,86]).entries()){
    const x=-200*((n-1)%10),z=200*Math.floor((n-1)/10);
    visit(x,z,'Ô '+n,['yellow','blue','green'][index],184);
    if(numbers)String(n).split('').forEach((digit,j)=>{
     const bars=['abcdef','bc','abdeg','abcdg','bcfg','acdfg'][digit];
     for(const [i,[dx,dz]] of [[0,42],[22,21],[22,-21],[0,-42],[-22,-21],[-22,21],[0,0]].entries()){
      if(bars.includes('abcdefg'[i]))paint(x+dx+32-64*j,z+dz,dx?9:48,dx?43:9,'black',.006);
     }
    });
   }
  }else if(key==='art'){
   tasks.push({title:'Khép nét vẽ',detail:goal,matches:e=>e.inkLength>=1&&Math.hypot(e.robotPosition.x,e.robotPosition.z)<.04});
  }else if(key==='shape'){
   for(const i of [0,800]){paint(-i,400,16,816);paint(-400,i,816,16)}
   for(const [x,z] of [[0,800],[-800,800],[-800,0],[0,0]])visit(x,z,'Góc '+(tasks.length+1),null,90);
  }else if(cargo){
   paint(0,0,500,300,'green');
   for(const s of [-1,1])add(s*400,1100,100,100,7,'blue',{shape:'disc',pushable:true,material:'metal',mass:.03});
   for(const n of [1,2])tasks.push({title:'Thu hồi '+n+'/2',detail:goal,matches:e=>{
    const d=e.metalPositions.filter(o=>!e.heldEntityIds.includes(o.id)&&Math.abs(o.x)<=.2&&Math.abs(o.z)<=.1);
    return d.length>=n&&(n===1||Math.hypot(d[0].x-d[1].x,d[0].z-d[1].z)>=.1);
   }});
  }else{
   for(const [x,z] of [[-300,400],[300,800],[-300,1200]]){
    for(const s of [-1,1])add(x+s*200,z,65,65,115,'yellow');
    visit(x,z,'Cổng '+(tasks.length+1),null,260);
   }
   visit(0,1600,'Về đích');
  }
  const model=cargo?'go-super-code-base-2-0':art?'go-super-code-base-2-0-pen-holder':key==='line'?'go-code-base-2-0-eye-down':'go-code-base-2-0';
  steps[id]=tasks;templates[id]={template:'basic',label:cargo?'Super Code Base 2.0':art?'Super Code Base · Pen':key==='line'?'Code Base · Eye Down':'Code Base 2.0',magnet:cargo};
  maps.push({...maps[1],id,name,objects,model,goal:{x:0,z:0,label:name},
   description:en+' · MindX · 2.000 × 2.000 mm · '+goal,policy:cargo?maps[1].policy:maps[0].policy});
 }
 function removeInk(scene,line){scene.remove(line);line.traverse(n=>{if(n.isMesh)n.material.dispose()})}
 const states=new WeakMap();
 function reset(id,b,meshes,scene){
  const old=states.get(b);
  if(old)for(const line of old.lines)removeInk(scene,line);
  const state={lines:[],length:0,x:0,z:0,flip:old?-old.flip:1,origins:new Map()};
  states.set(b,state);
  b.forEach((o,i)=>{
   if(id==='mx-vr-gates'&&!o.surface&&o.depth===.05)o.x=Math.sign(o.z-.8)*-.34*state.flip;
   if(id==='mx-vr-shuffle'&&(o.pushable||o.color==='yellow'))o.z=.82+Math.sign(o.x)*state.flip*.28;
   meshes[i].position.setX(o.x).setZ(o.z);
   if(o.pushable)state.origins.set(o.id,{x:o.x,z:o.z});
  });
  return state;
 }
 function update(id,b,meshes,scene,pose){
  const state=states.get(b)||reset(id,b,meshes,scene);
  const dx=pose.x-state.x,dz=pose.z-state.z,len=Math.hypot(dx,dz);
  if(!len)return;
  if(id==='mx-vr-art'||id==='mx-vr-shape'){
   const prev=state.lines.at(-1),angle=Math.atan2(dx,dz);
   let line=prev;
   if(!prev||Math.abs(prev.rotation.y-angle)>.005){
    line=meshes[0].clone();line.rotation.y=angle;
    line.traverse(node=>{if(node.isMesh){node.material=node.material.clone();node.material.color.setHex(0x1677eb)}});
    line.scale.set(.009,1,0);line.position.set(state.x,.009,state.z);
    scene.add(line);state.lines.push(line);
    if(state.lines.length>3000)removeInk(scene,state.lines.shift());
   }
   line.scale.z+=len/2;
   line.position.x+=dx/2;line.position.z+=dz/2;
   state.length+=len;
  }
  if(id==='mx-vr-castle'||id==='mx-vr-shuffle'){
   b.forEach((o,i)=>{
    if(!o.pushable)return;
    const x=o.x-pose.x,z=o.z-pose.z;
    if(Math.abs(x)>.13||Math.abs(z)>.13||x*dx+z*dz<=0)return;
    const nx=o.x+dx,nz=o.z+dz;
    if(Math.abs(nx)>.94||Math.abs(nz-.8)>.94||b.some(p=>p!==o&&p.pushable&&Math.abs(p.x-nx)<.118&&Math.abs(p.z-nz)<.118))return;
    o.x=nx;o.z=nz;meshes[i].position.setX(nx).setZ(nz);
   });
  }
  state.x=pose.x;state.z=pose.z;
 }
 function sample(b){
  const state=states.get(b);if(!state)return {};
  return {inkLength:state.length,movedBlocks:b.filter(o=>{
   const home=state.origins.get(o.id);return home&&Math.hypot(home.x-o.x,home.z-o.z)>=.16;
  }).length};
 }
 window.mxVR={reset,update,sample,has:id=>id?.startsWith('mx-vr-')||id?.startsWith('mx-disc-')};
})();
