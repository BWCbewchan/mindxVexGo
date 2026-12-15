// All layout values in mm. Simulator +Z is north, -X is east.
// VEX starting coordinates, custom MindX routes and scoring.
(()=>{
 const fields=[
  ['mx-disc-maze','Mê cung đĩa',-562,-907,'go-code-base-2-0-eye-forward'],
  ['mx-disc-sort','Di chuyển đĩa',-800,-800,'go-super-code-base-2-0'],
  ['mx-disc-port','Vận chuyển đĩa',0,-800,'go-super-code-base-2-0']
 ];
 const maps=[],steps={},templates={};
 for(const [id,name,x0,y0,model] of fields){
  const maze=id.endsWith('maze'),port=id.endsWith('port');
  const objects=[],tasks=[];
  const at=(x,y)=>({x:(x0-x)/1000,z:(y-y0)/1000});
  function box(x,y,w,d,h,color,extra={}){
   objects.push({id:id+'-'+objects.length,...at(x,y),width:w/1000,depth:d/1000,height:h/1000,color,...extra});
  }
  const paint=(x,y,w,d,color='black')=>box(x,y,w,d,1,color,{surface:true,y:.001});
  box(0,0,2000,2000,1,'white',{surface:true});
  for(let k=-800;k<=800;k+=200){paint(k,0,1.5,2000);paint(0,k,2000,1.5);objects.at(-1).role=objects.at(-2).role='decoration'}
  for(const s of [-1,1]){
   box(1010*s,0,20,2040,65,'black');box(0,1010*s,2000,20,65,'black');
  }
  const colors={green:'xanh lá',blue:'xanh dương',red:'đỏ'};
  if(maze){
   // Vertical targets, centred at window height. Turning before contact
   // leaves room for the rear axle to swing past the target.
   for(const [x,y,c] of [[-562,-310,'green'],[270,-500,'blue'],[80,290,'blue'],[-460,100,'green'],[-270,810,'red']]){
    box(x,y,130,130,88,c,{shape:'disc'});
    const a=at(x,y);
    tasks.push({title:'Tìm đĩa '+colors[c],detail:c==='red'?'Dừng trước đĩa đỏ.':c==='green'?'Rẽ phải 90° khi thấy xanh lá.':'Rẽ trái 90° khi thấy xanh dương.',matches:e=>e.eyeColor===c&&Math.hypot(e.robotPosition.x-a.x,e.robotPosition.z-a.z)<.22&&(c!=='red'||Math.abs(e.forwardSpeed)<.005)});
   }
  }else{
   const goals=[],discs=[];
   for(const [x,c] of [[-800,'blue'],[0,'red'],[800,'green']]){
    for(const s of [-1,1]){
     paint(x+s*189,-800,14,392,c);paint(x,-800+s*189,392,14,c);
    }
    goals.push({...at(x,-800),color:c});
    for(const y of (port?[300,560,820]:[0,400,800])){
     box(x,y,100,100,7,c,{shape:'disc',pushable:true,material:'metal',mass:.03});
     discs.push(objects.at(-1));
    }
   }
   if(port){
    for(const s of [-1,1]){
     box(410*s,260,40,920,105,'black');box(570*s,-180,300,40,105,'black');
     box(410*s,740,110,110,150,'yellow',{shape:'disc'});
    }
   }else for(const x of [-400,400])box(x,300,24,1400,90,'black');
   for(let n=1;n<=discs.length;n++)tasks.push({title:'Phân loại '+n+'/9 đĩa',detail:'Thả trọn đĩa vào ô cùng màu. Có thể chọn thứ tự bất kỳ.',matches:e=>(e.metalPositions||[]).filter(d=>!e.heldEntityIds?.includes(d.id)&&goals.some(g=>g.color===d.color&&Math.abs(d.x-g.x)<=.132&&Math.abs(d.z-g.z)<=.132)).length>=n});
  }
  steps[id]=tasks;
  templates[id]={template:'basic',label:maze?'Eye Forward':'Super Code Base 2.0',magnet:!maze};
  maps.push({id,name,model,version:1,practice:true,checkpoints:[],goal:{...at(0,0),label:name},objects,
   description:'MindX · 2.000 × 2.000 mm · Ô 200 mm · Xuất phát ('+x0+', '+y0+') mm. '+(maze?'Dùng mắt trước. Xanh lá rẽ phải, xanh dương rẽ trái, đỏ dừng.':(port?'Đi vòng qua cổng. ':'Tiến 750 mm đến đĩa xanh đầu tiên. ')+'Dùng mắt dưới và nam châm phân loại 9 đĩa vào ô cùng màu.'),
   policy:{allowedVehicleIds:'any',allowedDrivetrainIds:['differential'],requiredCapabilities:['drive','turn','read-color',...maze?[]:['magnet']],deviceRules:[{kind:'eye',min:1},...maze?[]:[{kind:'electromagnet',min:1,max:1}]],recommendedBuildIds:['default-two-motor']}});
 }
 // Test robot-local CAD column bounds against axis-aligned field walls.
 function motion(group,last,next,objects){
  const c=Math.cos(next.heading),s=Math.sin(next.heading),C=Math.abs(c),S=Math.abs(s);
  for(const b of group.cadBoxes||[]){
   const x=next.x+c*b.center.x+s*b.center.z,z=next.z-s*b.center.x+c*b.center.z;
   const [w,h,d]=b.size.map(v=>v/2);
   for(const o of objects){
    if(o.surface||o.pushable||b.center.y-h>o.height)continue;
    const dx=x-o.x,dz=z-o.z,a=o.width/2,l=o.depth/2;
    const u=Math.abs(c*dx-s*dz),v=Math.abs(s*dx+c*dz);
    const hit=o.shape==='disc'?Math.hypot(Math.max(0,u-w),Math.max(0,v-d))<a:
      Math.abs(dx)<a+C*w+S*d&&Math.abs(dz)<l+S*w+C*d&&u<w+C*a+S*l&&v<d+S*a+C*l;
    if(hit)return {pose:last,collided:true};
   }
  }
  return {pose:next,collided:false};
 }
 window.mxDiscFields={maps,steps,templates,motion};
})();
