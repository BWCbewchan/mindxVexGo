// Reuse the editor's own IQ dropdowns, stack connections and C++ generators.
window.initLessonIQ = req => {
 const send=data=>parent.postMessage({channel:'iq-lesson',...data},location.origin)
 const params=new URLSearchParams(location.search), delivery=params.get('delivery'), winch=params.has('winch'), id=Number(params.get('id')), solution=params.has('answer')
 if(params.has('render')){
  // Render mode for `npm run slides -- blocks`: real VEXcode IQ blocks from XML, used for answer pictures.
  const wait=setInterval(()=>{
   const B=window.Blockly,main=B?.getMainWorkspace?.()
   if(!main||!document.querySelector('#lesson'))return
   clearInterval(wait)
   for(const n of ['Motion','Sensing','Looks'])req('./src/Blockly/Blocks/IQ/IQ_'+n+'.ts')['create'+n+'Blocks']()
   const cfg=req('./src/Blockly/IQ_ConfigData.ts')
   for(const n of ['Motor','TouchLED','Bumper','Drivetrain','Inertial','Distance','Optical'])cfg['set'+n+'List']?.([[n==='Drivetrain'?'Drivetrain':n,n]])
   req('./src/Blockly/Blocks/IQ/IQ_Event.ts').createEventsBlocks()
   req('./src/Blockly/Blocks/IQ/IQ_Control.ts').createControlBlocks()
   const w=B.inject('lesson',{theme:main.getTheme(),renderer:main.options.renderer,media:'/editor/lib/@vexcode/blockly/media/',scrollbars:false,zoom:{startScale:1}})
   window.blockTypes=()=>Object.keys(B.Blocks).filter(k=>k.startsWith('iq_'))
   window.blockXml=type=>{w.clear();const b=w.newBlock(type);b.initSvg();b.render();return B.Xml.domToText(B.Xml.blockToDom(b))}
   window.renderBlocks=xml=>{
    w.clear();B.Xml.domToWorkspace(B.Xml.textToDom(xml),w)
    const top=w.getTopBlocks(true);top.forEach((b,k)=>b.moveTo?b.moveTo(new B.utils.Coordinate(20,20+k*40)):b.moveBy(20,20))
    w.scrollX=0;w.scrollY=0;w.render?.()
    const r=w.getBlocksBoundingBox(),s=w.scale,o=w.getOriginOffsetInPixels?.()||{x:0,y:0}
    const box=document.querySelector('#lesson .blocklyBlockCanvas').getBoundingClientRect()
    return {x:box.x,y:box.y,w:box.width,h:box.height,blocks:w.getAllBlocks(false).length,scale:s,r,o}
   }
   window.renderReady=true
  },120)
  return
 }
 const timer=setInterval(()=>{
 const B=window.Blockly, main=B?.getMainWorkspace?.()
 if(!main||!document.querySelector('#lesson'))return
 clearInterval(timer)
 try{
 for(const n of ['Motion','Sensing','Looks'])req('./src/Blockly/Blocks/IQ/IQ_'+n+'.ts')['create'+n+'Blocks']()
const cfg=req('./src/Blockly/IQ_ConfigData.ts');for(const n of ['Motor','TouchLED','Bumper','Drivetrain'])cfg['set'+n+'List']?.([[n,n]])
req('./src/Blockly/Blocks/IQ/IQ_Event.ts').createEventsBlocks()
req('./src/Blockly/Blocks/IQ/IQ_Control.ts').createControlBlocks()

 req('./src/Blockly/Generators/cpp/inputs.ts').defineInputBlocksToCPP();req('./src/Blockly/Generators/cpp/Common_Control.ts').defineCommonControlBlocksToCPP();for(let n of ['Motion','Sensing','Looks','Event','Control'])req('./src/Blockly/Generators/cpp/IQ/IQ_'+n+'.ts')['defineIQ'+n+'BlocksToCPP']()

 const deliveryPresets={
  corner:[["speed",50],["distance",2000],["turn",-90],["distance",2500],["turn",90],["distance",2000]],
  straight:[["speed",50],["drive",1],["wait",6],["stop",0]],
  zigzag:[["speed",50],["distance",2000],["turn",90],["distance",2000],["turn",-90],["distance",2000],["turn",-90],["distance",3000]]
 }
 const dtypes={speed:"drivetrain_set_drive_velocity",turnSpeed:"drivetrain_set_turn_velocity",distance:"drivetrain_drive_for",drive:"drivetrain_drive",turn:"drivetrain_turn_for",wait:"control_wait",stop:"motion_stop_driving"}
 const dtInputs={speed:"VELOCITY",turnSpeed:"VELOCITY",distance:"AMOUNT",turn:"AMOUNT",wait:"DURATION"}
 const dtKind=Object.fromEntries(Object.entries(dtypes).map(([k,v])=>[v,k]));
 function dbBlock(kind,value,next=''){
  const num=dtInputs[kind],fields=kind==="drive"||kind==="distance"?'<field name="DIRECTION">'+(value>=0?'fwd':'rev')+'</field>':kind==="turn"?'<field name="TURNDIRECTION">'+(value>=0?'right':'left')+'</field>':'';
  const units=kind==="distance"?'<field name="UNITS">mm</field>':kind==="speed"||kind==="turnSpeed"?'<field name="UNITS">pct</field>':'';
  return '<block type="iq_'+dtypes[kind]+'">'+fields+units+(num?'<value name="'+num+'"><shadow type="math_number"><field name="NUM">'+Math.abs(value)+'</field></shadow></value>':'')+(next?'<next>'+next+'</next>':'')+'</block>';
 }
 const defaults={speed:50,turnSpeed:35,distance:2000,drive:1,turn:90,wait:1,stop:0};
 function compileDelivery(block,cpp){
  const kind=dtKind[block.type.slice(3)];
  const name=dtInputs[kind],input=name&&block.getInputTargetBlock(name);
  if(name&&(!input||input.type!=="math_number"))throw Error("Dùng số trực tiếp cho quãng đường, góc, thời gian hoặc tốc độ.");
  let value=name?Number(input.getFieldValue("NUM")):kind==="drive"?1:0;
  if(value<0||!Number.isFinite(value))throw Error("Nhập số không âm rồi chọn hướng của lệnh.");
  if(kind==="distance"){const units=block.getFieldValue("UNITS");value*=units==="inches"?25.4:units==="cm"?10:1;}
  if(kind==="distance"||kind==="drive")value*=block.getFieldValue("DIRECTION")==="rev"?-1:1;
  if(kind==="turn")value*=block.getFieldValue("TURNDIRECTION")==="left"?-1:1;
  if(kind==="wait"&&/msec/.test(cpp))value/=1000;
  return {kind,value,cpp,id:block.id};
 }
 const wtypes={speed:"motion_set_motor_velocity",spin:"motion_spin",wait:"control_wait",stop:"motion_stop_motor"};
 const winchKind=Object.fromEntries(Object.entries(wtypes).map(([k,v])=>[v,k]));
 const winchDefaults={speed:30,spin:1,wait:2,stop:0};
 function winchBlock(kind,value,next=''){
  const num=kind==="speed"?"VELOCITY":kind==="wait"?"DURATION":"";
  return '<block type="iq_'+wtypes[kind]+'">'+(kind==="speed"?'<field name="UNITS">pct</field>':kind==="spin"?'<field name="DIRECTION">'+(value>=0?'fwd':'rev')+'</field>':'')+(num?'<value name="'+num+'"><shadow type="math_number"><field name="NUM">'+value+'</field></shadow></value>':'')+(next?'<next>'+next+'</next>':'')+'</block>';
 }
 function compileWinch(block,cpp){
  const kind=winchKind[block.type.slice(3)];
  const field=kind==="speed"?"VELOCITY":kind==="wait"?"DURATION":"",input=field&&block.getInputTargetBlock(field);
  if(field&&(!input||input.type!=="math_number"))throw Error("Nhập một số cho tốc độ hoặc thời gian chờ.");
  let value=field?Number(input.getFieldValue("NUM")):kind==="spin"?(block.getFieldValue("DIRECTION")==="rev"?-1:1):0;
  if(!Number.isFinite(value)||field&&value<0)throw Error("Nhập số không âm.");
  if(kind==="speed"&&block.getFieldValue("UNITS")!=="pct")throw Error("Dùng % cho tốc độ trong mô phỏng tời.");
  if(kind==="wait"&&/msec/.test(cpp))value/=1000;
  return {kind,value,cpp,id:block.id};
 }
 if(delivery&&!Object.hasOwn(deliveryPresets,delivery))throw Error("Không tìm thấy sa bàn.");
 const ops=['events_when_started','looks_clear_all_rows_new','looks_print_new','control_wait_until','motion_spin','looks_clear_all_rows_new','looks_print_new','control_wait_until','motion_stop_motor','looks_clear_all_rows_new','looks_print_new']
 const names={2:'READY',6:'RUN',10:'STOP'}
 const block=(i,next='')=>'<block type="iq_'+ops[i]+'">'+(names[i]?'<value name="DATA"><shadow type="text"><field name="TEXT">'+names[i]+'</field></shadow></value>':'')+(i===3||i===7?'<value name="CONDITION"><block type="iq_sensing_pressing_'+(i===3?'touchled':'bumper')+'"/></value>':'')+(next?'<next>'+next+'</next>':'')+'</block>'
 const toolbox='<xml><category name="VEX IQ" id="motion" colour="#316adb">'+(winch?Object.entries(winchDefaults).map(([k,v])=>winchBlock(k,v)).join(''):delivery?Object.entries(defaults).map(([k,v])=>dbBlock(k,v)).join(''):[4,8,3,7,1,2,6,10].map(i=>block(i)).join(''))+'</category></xml>'
 const w=B.inject('lesson',{toolbox,theme:main.getTheme(),renderer:main.options.renderer,media:'/editor/lib/@vexcode/blockly/media/',trashcan:true,scrollbars:true,zoom:{controls:true,wheel:true,startScale:.68,minScale:.35,maxScale:1.2}})
 const key='iq-program-v2:'+String(params.get('workspace')||'standalone').slice(0,128)+':'+(winch?'winch':delivery||id)
 function stored(){try{return sessionStorage.getItem(key)}catch{return null}}
 function sanitizeStarter(raw){
  if(typeof raw!=="string"||raw.length>48000||/<!\s*(doctype|entity)/i.test(raw))throw Error("Gói khối lệnh không hợp lệ.");
  const xml=B.Xml.textToDom(raw);
  if(xml.localName!=="xml")throw Error("Không đọc được cấu trúc khối lệnh.");
  const elements=[...xml.querySelectorAll("*")];
  if(elements.length>650)throw Error("Quá nhiều khối lệnh trong mẫu.");
  const tags=new Set(["block","shadow","field","value","next","mutation","comment","statement","variables","variable","data"]);
  const types=new Set([...(winch?["events_when_started",...Object.values(wtypes)]:delivery?["events_when_started",...Object.values(dtypes)]:ops).map(x=>"iq_"+x),"iq_sensing_pressing_touchled","iq_sensing_pressing_bumper","text","math_number","logic_boolean"]);
  for(const element of elements){
   if(!tags.has(element.localName))throw Error("Gói khối lệnh có phần tử không được hỗ trợ.");
   if((element.localName==="block"||element.localName==="shadow")&&!types.has(element.getAttribute("type")))throw Error("Khối lệnh ngoài phạm vi lab VEX IQ này.");
   if([...element.attributes].some(a=>/^on/i.test(a.name)||/^(href|src|style)$/i.test(a.localName)))throw Error("Có thuộc tính không được hỗ trợ trong mẫu.");
  }
  return xml;
 }
 let savedStarter=null;
 function reset(restore=false){
 w.clear()
 let order=ops.map((_,i)=>i).slice(0,solution?(id===1?7:11):[0,1,7,11][id])
 if(!solution&&id===3)[order[3],order[4]]=[4,3]
 const stack=delivery?(solution?deliveryPresets[delivery].reduceRight((tail,[k,v])=>dbBlock(k,v,tail),''):''):null
 const base=winch?block(0,Object.entries(winchDefaults).reduceRight((chain,[k,v])=>winchBlock(k,v,chain),'')):delivery?block(0,stack):order.reduceRight((next,i)=>block(i,next),'');
 const xml=restore&&!solution&&stored()||(!solution&&savedStarter)||'<xml>'+base+'</xml>'
 B.Xml.domToWorkspace(B.Xml.textToDom(xml),w)
 const first=w.getTopBlocks(false)[0]
 if(first){first.setDeletable(false);if(!restore||!stored())first.moveBy(28,20)}
 w.scrollCenter?.()
 }
 reset(true)
 if(!solution)w.getToolbox()?.selectCategoryById("motion")
 w.addChangeListener(e=>{if(e.isUiEvent||e.type==='ui'||e.type==='viewport_change')return
 if(!solution)try{sessionStorage.setItem(key,B.Xml.domToText(B.Xml.workspaceToDom(w)))}catch{}
 send({edited:true})})
 function compile(){
 const roots=w.getTopBlocks(true)
 if(roots.length!==1||roots[0].type!=='iq_events_when_started')throw Error('Nối tất cả khối vào một chuỗi dưới when started.')
 const program=[]
 for(let b=roots[0].getNextBlock();b;b=b.getNextBlock()){
 if(!b.type.startsWith('iq_')||(winch?!Object.hasOwn(winchKind,b.type.slice(3)):delivery?!Object.hasOwn(dtKind,b.type.slice(3)):!ops.includes(b.type.slice(3))))throw Error('Có khối ngoài phạm vi bài học.')
 if(b.type==='iq_control_wait_until'&&!b.getChildren(false).some(c=>c.type.startsWith('iq_sensing_')))throw Error('Gắn cảm biến vào wait until.')
 const cpp=B.CPP[b.type](b).trim()
 program.push(winch?compileWinch(b,cpp):delivery?compileDelivery(b,cpp):{cpp,id:b.id})
 }
 if(!program.length)throw Error('Kéo thêm lệnh dưới when started.')
 send(winch?{winchProgram:program}:delivery?{deliveryProgram:program}:{program})
 }
 window.addEventListener('message',e=>{
 if(e.source!==parent||e.origin!==location.origin)return
 try{
 if(e.data==='compile')compile()
 if(!solution&&typeof e.data?.loadStarter==='string'){
  sanitizeStarter(e.data.loadStarter);
  const hadLocal=stored();
  savedStarter=e.data.loadStarter;
  if(e.data.force||!hadLocal)reset(false);
 }
 if(!solution&&e.data==='exportStarter'){
  const starterXml=B.Xml.domToText(B.Xml.workspaceToDom(w));
  sanitizeStarter(starterXml);
  savedStarter=starterXml;
  send({starterXml});
 }
 if(e.data==='reset')reset()
 if(e.data?.highlight!==undefined)w.highlightBlock(e.data.highlight)
 }catch(err){send({error:err.message})}
 })
 send({ready:true})
 }catch(err){console.error(err);send({error:err.message})}
 },120)
}
