// Compiled together with missions.ts for the standalone RoboCode frame.
window.mxCustomField = maps => {
 const straight=maps.find(m=>m.id==='straight');
 const metal=maps.find(m=>m.id==='metal-retrieval');
 const point=i=>({x:7-i%15,z:7-Math.floor(i/15)});
 function add(b,id){
  const objects=[...straight.objects];
  const colors=['red','blue','green'];
  const kinds=['wall','post','crate','line',...colors,'disc'];
  const cells=[...b.cp,...kinds.flatMap(k=>b[k]||[]),b.goal,112];
  if(typeof b.name!=='string'||cells.some(i=>!Number.isInteger(i)||i<0||i>224)||new Set(cells).size!==cells.length)throw Error('Invalid cells '+id);
  const count=b.disc?.length||0;
  const eye=colors.some(c=>b[c]?.length)||b.line?.length;
  const selected=robots.find(r=>r.slug===b.robot);
  const model=b.robot==='iq-delivery'?'iq-delivery':selected?.slug||(count?'go-super-code-base-2-0':eye?'go-code-base-2-0-eye-down':'go-code-base-2-0');
  const robot=model==='iq-delivery'?{motors:2,title:'VEX IQ · Xe giao hàng',magnet:false,led:false}:robots.find(r=>r.slug===model);
  window.mxDiscFields.templates[id]={template:robot.motors===1&&!window.mxSlideData?.board?'single-motor':'basic',label:robot.title,magnet:robot.magnet,ledBumper:robot.led&&robot.motors>1};
  for(const k of kinds)for(const [n,i] of (b[k]||[]).entries()){
   const obj={id:k+'-'+i,...point(i),width:.95,depth:.95,height:.65,color:'blue'};
   if(k==='post')Object.assign(obj,{shape:'disc',color:'yellow',width:.8,depth:.8,height:1});
   if(k==='crate')Object.assign(obj,{color:'green',width:.72,depth:.72,pushable:true,mass:.25});
   if(colors.includes(k)||k==='line')Object.assign(obj,{surface:true,color:k==='line'?'black':k,width:1,depth:1,y:.002,height:.004});
   if(k==='disc')Object.assign(obj,{width:.42,depth:.42,height:.06,color:colors[n%3],shape:'disc',pushable:true,material:'metal',mass:.3});
   Object.assign(obj,spec(k,n,b.settings?.[i]));
   if(k==='crate')obj.customCargo=true;
   objects.push(obj);
  }
  const goal={...point(b.goal),label:count?'GIAO HÀNG':'ĐÍCH'};
  const deliveryZone={...goal,width:2.5,depth:2.5};
  const description=count?'Dùng nam châm đưa đủ '+count+' đĩa vào vùng giao hàng. Tắt nam châm để thả từng đĩa.':
   (b.cp.length?'Đi qua '+b.cp.length+' điểm theo thứ tự rồi đến đích.':'Đưa xe đến đích.')+
   (eye?' Dùng Eye hướng xuống để đọc màu trên sàn.':'')+(b.crate?.length?' Có thể đẩy thùng hàng để mở đường.':'');
  maps.push({...count?metal:straight,id,customEnvironment:b.environment,name:b.name.slice(0,60).replace(/[<>]/g,''),model,description,objects,goal,
   difficulty:b.difficulty||'medium',checkpoints:b.cp.map((i,n)=>({...point(i),label:'CP'+(n+1)})),
   ...count?{deliveryZone,objectives:[{...metal.objectives[0],title:'Giao đủ '+count+' đĩa',targetCount:count,deliveryZone},metal.objectives[1]]}:{}});
 }
 for(const b of designs)add(b,b.id);
 const id=new URLSearchParams(location.search).get('challenge');
 if(!/^custom-[a-f0-9-]{36}$/.test(id))return;
 try{
  const data=window.mxSlideData?.board;
  const field=data?JSON.parse(data):JSON.parse(localStorage.getItem('mx.custom.fields.v1')||'{}')[id];
  add(field,id);
  if(data)window.mxSlideField=maps.at(-1);
 }
 catch(error){console.warn('Không đọc được sa bàn',error)}
};