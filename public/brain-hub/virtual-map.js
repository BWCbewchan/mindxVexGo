/* Brain Hub Floating Mini-Map — reuses existing RoboCode 3D stage & /challenges maps */
(function(){
 'use strict';

 const DEFAULT_MAPS=[
  {id:'straight',name:'01 · Đường thẳng'},
  {id:'corner',name:'02 · Góc vuông'},
  {id:'zigzag',name:'03 · Đường zíc zắc'},
  {id:'mx-vr-wall',name:'Mê cung tường'},
  {id:'mx-disc-maze',name:'Mê cung đĩa'}
 ];

 const CUSTOM_FIELDS_KEY='mx.custom.fields.v1';

 function makeUuid(){
  if(typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function'){
   try{return crypto.randomUUID()}catch{}
  }
  const bytes=new Uint8Array(16);
  if(typeof crypto!=='undefined'&&typeof crypto.getRandomValues==='function')crypto.getRandomValues(bytes);
  else for(let i=0;i<16;i++)bytes[i]=Math.floor(Math.random()*256);
  bytes[6]=(bytes[6]&0x0f)|0x40;
  bytes[8]=(bytes[8]&0x3f)|0x80;
  const h=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
 }

 function readCustomFields(){
  try{
   const raw=JSON.parse(localStorage.getItem(CUSTOM_FIELDS_KEY)||'{}');
   return raw&&typeof raw==='object'?raw:{};
  }catch{return {}}
 }
 function getCustomBoard(id){
  if(!id||!id.startsWith('custom-'))return undefined;
  return readCustomFields()[id];
 }
 function saveCustomBoard(id,board){
  if(!id||!id.startsWith('custom-')||!board||typeof board!=='object')return;
  try{
   const all=readCustomFields();
   all[id]=board;
   localStorage.setItem(CUSTOM_FIELDS_KEY,JSON.stringify(all));
  }catch{}
 }
 function getCustomMaps(){
  return Object.entries(readCustomFields()).map(([id,b])=>({
   id,
   name:(b&&typeof b.name==='string'&&b.name.trim())?b.name.trim():'Sa bàn tự tạo',
   description:'Sa bàn 3D tự thiết kế',
   difficulty:'custom',
   customBoard:b
  })).reverse();
 }
 function deleteCustomBoard(id){
  if(!id||!id.startsWith('custom-'))return;
  try{
   const all=readCustomFields();
   delete all[id];
   localStorage.setItem(CUSTOM_FIELDS_KEY,JSON.stringify(all));
  }catch{}
 }
 function captureBuilderPreview(iframe){
  try{
   const src=iframe.contentDocument?.querySelector('canvas');
   if(!src||!src.width||!src.height)return '';
   const out=document.createElement('canvas');
   out.width=360;out.height=225;
   const ctx=out.getContext('2d');
   if(!ctx)return '';
   const sr=src.width/src.height,dr=out.width/out.height;
   let sx=0,sy=0,sw=src.width,sh=src.height;
   if(sr>dr){sw=src.height*dr;sx=(src.width-sw)/2}
   else{sh=src.width/dr;sy=(src.height-sh)/2}
   ctx.drawImage(src,sx,sy,sw,sh,0,0,out.width,out.height);
   const data=out.toDataURL('image/webp',0.78);
   return data.length>200?data:'';
  }catch{return ''}
 }
 function renderCustomThumb(board){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 170 170');
  svg.className.baseVal='vmap-custom-svg';
  const ns='http://www.w3.org/2000/svg';
  const mk=(tag,attrs)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el};
  svg.append(mk('rect',{x:0,y:0,width:170,height:170,fill:'#eaf1f8'}));
  svg.append(mk('rect',{x:10,y:10,width:150,height:150,rx:4,fill:'#ffffff',stroke:'#64748b','stroke-width':2}));
  for(let i=1;i<15;i++){
   svg.append(mk('line',{x1:10+i*10,y1:10,x2:10+i*10,y2:160,stroke:'#e2e8f0','stroke-width':0.7}));
   svg.append(mk('line',{x1:10,y1:10+i*10,x2:160,y2:10+i*10,stroke:'#e2e8f0','stroke-width':0.7}));
  }
  const cell=(idx,color,r=0)=>{
   const x=10+(idx%15)*10,y=10+Math.floor(idx/15)*10;
   if(r)svg.append(mk('circle',{cx:x+5,cy:y+5,r,fill:color}));
   else svg.append(mk('rect',{x:x+1,y:y+1,width:8,height:8,rx:1.5,fill:color}));
  };
  const palette={line:'#1f2937',red:'#ef4444',green:'#22c55e',blue:'#3b82f6',wall:'#334155',post:'#475569',crate:'#d97706',disc:'#7c3aed'};
  for(const [k,color] of Object.entries(palette)){
   if(Array.isArray(board?.[k]))for(const idx of board[k])cell(idx,color,k==='post'||k==='disc'?3.5:0);
  }
  if(Array.isArray(board?.cp)){
   board.cp.forEach(idx=>{
    const x=10+(idx%15)*10+5,y=10+Math.floor(idx/15)*10+5;
    svg.append(mk('circle',{cx:x,cy:y,r:4.2,fill:'#fff',stroke:'#f59e0b','stroke-width':2}));
   });
  }
  if(Number.isInteger(board?.goal)){
   const gx=10+(board.goal%15)*10+5,gy=10+Math.floor(board.goal/15)*10+5;
   svg.append(mk('circle',{cx:gx,cy:gy,r:4.8,fill:'#10b981',stroke:'#fff','stroke-width':1.5}));
  }
  const sx=10+(112%15)*10+5,sy=10+Math.floor(112/15)*10+5;
  svg.append(mk('circle',{cx:sx,cy:sy,r:4.5,fill:'#2e92f7',stroke:'#fff','stroke-width':1.5}));
  return svg;
 }

 /* --------------------------------------------------------------------------
  * VEXcode GO XML -> RoboCode Blockly JSON translator
  * Converts student's VEXcode GO blocks into RoboCode's native Blockly state
  * so clicking Run in Virtual Mode executes the exact blocks in the 3D scene.
  * ------------------------------------------------------------------------*/
 function directChildren(el,tag){
  const out=[];
  if(!el||!el.children)return out;
  for(let i=0;i<el.children.length;i++){
   const c=el.children[i];
   if(!tag||c.localName===tag||c.tagName.toLowerCase()===tag)out.push(c);
  }
  return out;
 }
 function directChildByName(el,tag,name){
  for(const c of directChildren(el,tag)){
   if(c.getAttribute('name')===name)return c;
  }
  return null;
 }
 function getFieldEl(el,name){
  return directChildByName(el,'field',name);
 }
 function getFieldVal(el,name,fallback=''){
  const f=getFieldEl(el,name);
  return f?String(f.textContent||'').trim():fallback;
 }
 function getValueChild(el,name){
  const v=directChildByName(el,'value',name);
  if(!v)return null;
  for(const c of directChildren(v)){
   const t=c.localName||c.tagName.toLowerCase();
   if(t==='block')return c;
  }
  for(const c of directChildren(v)){
   const t=c.localName||c.tagName.toLowerCase();
   if(t==='shadow')return c;
  }
  return null;
 }
 function getStatementChild(el,name){
  const s=directChildByName(el,'statement',name);
  if(!s)return null;
  return directChildren(s,'block')[0]||null;
 }
 function getNextBlock(el){
  const n=directChildren(el,'next')[0];
  if(!n)return null;
  return directChildren(n,'block')[0]||null;
 }

 function vexGoDraftToRoboCodeState(draftJson,robot){
  if(!draftJson||typeof draftJson!=='string'){
   return {ok:false,empty:true,reason:'Chưa đọc được khối lệnh từ Studio.'};
  }
  let parsed;
  try{parsed=JSON.parse(draftJson)}catch{
   return {ok:false,empty:true,reason:'Dữ liệu khối lệnh chưa hợp lệ.'};
  }
  if(!parsed||typeof parsed.workspace!=='string'){
   return {ok:false,empty:true,reason:'Chưa có không gian khối lệnh.'};
  }
  let doc;
  try{
   doc=new DOMParser().parseFromString(parsed.workspace,'application/xml');
  }catch{
   return {ok:false,empty:true,reason:'Không phân tích được XML khối lệnh.'};
  }
  const root=doc?.documentElement;
  if(!root||root.localName!=='xml'||root.querySelector('parsererror')){
   return {ok:false,empty:true,reason:'Không đọc được cấu trúc khối lệnh.'};
  }

  const hasDrivetrain=!robot||((robot.version===3?robot.vehicleId:robot.drive)!=='single-motor');
  const hasScreen=!robot||(Array.isArray(robot.screens)&&robot.screens.length>0);
  const hasLedBumper=!robot||(Array.isArray(robot.modules)&&robot.modules.some(m=>m.kind==='bumper'&&m.led));
  const ledBumperId=(robot&&Array.isArray(robot.modules))?(robot.modules.find(m=>m.kind==='bumper'&&m.led)?.id||'__legacy__'):'__legacy__';

  const variables=[];
  const varIdByName=new Map();
  const varIdSet=new Set();
  for(const varsNode of directChildren(root,'variables')){
   for(const v of directChildren(varsNode,'variable')){
    const name=String(v.textContent||'').trim();
    if(!name)continue;
    const id=v.getAttribute('id')||('var_'+variables.length);
    if(!varIdSet.has(id)){
     varIdSet.add(id);
     varIdByName.set(name,id);
     variables.push({name,id});
    }
   }
  }
  function ensureVar(el,fieldName){
   const f=getFieldEl(el,fieldName)||getFieldEl(el,'VAR');
   const name=f?String(f.textContent||'').trim():'myVariable';
   const attrId=f?.getAttribute('id')||'';
   let id=attrId||varIdByName.get(name);
   if(!id){
    id='var_'+variables.length;
   }
   if(!varIdSet.has(id)){
    varIdSet.add(id);
    varIdByName.set(name||id,id);
    variables.push({name:name||'myVariable',id});
   }
   return id;
  }

  const warnings=[];
  const warnOnce=msg=>{if(!warnings.includes(msg))warnings.push(msg)};
  let seq=1;
  const nextId=()=>'bh_'+(seq++);

  const numShadow=n=>({shadow:{type:'math_number',id:nextId(),fields:{NUM:Number.isFinite(Number(n))?Number(n):0}}});
  const textShadow=t=>({shadow:{type:'vex_text',id:nextId(),fields:{TEXT:String(t??'')}}});

  function convertNumberExpr(el,fallback=0){
   if(!el)return numShadow(fallback);
   const type=el.getAttribute('type')||'';
   if(type==='math_number'||type==='math_whole_number'||type==='math_positive_number'||type==='math_integer'||type==='math_angle'){
    const raw=getFieldVal(el,'NUM',String(fallback));
    const num=Number(raw);
    return numShadow(Number.isFinite(num)?num:fallback);
   }
   const blk=convertValueBlock(el);
   if(!blk)return numShadow(fallback);
   if(blk.type==='math_number')return {shadow:blk};
   return {block:blk,shadow:{type:'math_number',id:nextId(),fields:{NUM:fallback}}};
  }

  function convertBoolExpr(el){
   if(!el)return {block:{type:'logic_boolean',id:nextId(),fields:{BOOL:'FALSE'}}};
   const blk=convertValueBlock(el);
   if(!blk)return {block:{type:'logic_boolean',id:nextId(),fields:{BOOL:'FALSE'}}};
   return {block:blk};
  }

  function convertTextExpr(el){
   if(!el)return textShadow('');
   const type=el.getAttribute('type')||'';
   if(type==='text'){
    return textShadow(getFieldVal(el,'TEXT',''));
   }
   const blk=convertValueBlock(el);
   if(!blk)return textShadow('');
   if(blk.type==='vex_text')return {shadow:blk};
   return {block:blk,shadow:{type:'vex_text',id:nextId(),fields:{TEXT:''}}};
  }

  function mapMathOp(raw){
   const u=String(raw||'').toUpperCase();
   if(u==='ABS'||u==='FLOOR'||u==='SQRT'||u==='SIN'||u==='COS'||u==='TAN')return u;
   if(u==='CEIL'||u==='CEILING')return 'CEILING';
   return 'ABS';
  }

  function convertValueBlock(el){
   if(!el)return null;
   const type=el.getAttribute('type')||'';
   switch(type){
    case 'math_number':
    case 'math_whole_number':
    case 'math_positive_number':
    case 'math_integer':
    case 'math_angle':{
     const num=Number(getFieldVal(el,'NUM','0'));
     return {type:'math_number',id:nextId(),fields:{NUM:Number.isFinite(num)?num:0}};
    }
    case 'text':
     return {type:'vex_text',id:nextId(),fields:{TEXT:getFieldVal(el,'TEXT','')}};
    case 'logic_boolean':
     return {type:'logic_boolean',id:nextId(),fields:{BOOL:getFieldVal(el,'BOOL','FALSE').toUpperCase()==='TRUE'?'TRUE':'FALSE'}};
    case 'go_operator_add':
    case 'go_operator_subtract':
    case 'go_operator_multiply':
    case 'go_operator_divide':{
     const opMap={go_operator_add:'ADD',go_operator_subtract:'MINUS',go_operator_multiply:'MULTIPLY',go_operator_divide:'DIVIDE'};
     return {
      type:'math_arithmetic',id:nextId(),
      fields:{OP:opMap[type]},
      inputs:{A:convertNumberExpr(getValueChild(el,'NUM1'),0),B:convertNumberExpr(getValueChild(el,'NUM2'),0)}
     };
    }
    case 'go_operator_math':{
     const sym=getFieldVal(el,'MATH','+');
     const op=sym==='-'?'MINUS':sym==='*'?'MULTIPLY':sym==='/'?'DIVIDE':'ADD';
     return {
      type:'math_arithmetic',id:nextId(),
      fields:{OP:op},
      inputs:{A:convertNumberExpr(getValueChild(el,'NUM1'),0),B:convertNumberExpr(getValueChild(el,'NUM2'),0)}
     };
    }
    case 'math_arithmetic':
     return {
      type:'math_arithmetic',id:nextId(),
      fields:{OP:getFieldVal(el,'OP','ADD')},
      inputs:{A:convertNumberExpr(getValueChild(el,'A'),0),B:convertNumberExpr(getValueChild(el,'B'),0)}
     };
    case 'go_operator_random':
     return {
      type:'vex_random',id:nextId(),
      inputs:{FROM:convertNumberExpr(getValueChild(el,'FROM'),1),TO:convertNumberExpr(getValueChild(el,'TO'),10)}
     };
    case 'go_operator_round':
    case 'go_operator_round468':
     return {
      type:'vex_round',id:nextId(),
      inputs:{NUM:convertNumberExpr(getValueChild(el,'NUM'),0)}
     };
    case 'go_operator_remainder':
     return {
      type:'vex_remainder',id:nextId(),
      inputs:{A:convertNumberExpr(getValueChild(el,'NUM1'),0),B:convertNumberExpr(getValueChild(el,'NUM2'),1)}
     };
    case 'go_operator_function':
     return {
      type:'vex_math_function',id:nextId(),
      fields:{OP:mapMathOp(getFieldVal(el,'OPERATOR','')||getFieldVal(el,'OP','ABS'))},
      inputs:{NUM:convertNumberExpr(getValueChild(el,'NUM'),0)}
     };
    case 'go_operator_greater_than':
    case 'go_operator_less_than':
    case 'go_operator_equal_to':{
     const cmp={go_operator_greater_than:'GT',go_operator_less_than:'LT',go_operator_equal_to:'EQ'}[type];
     return {
      type:'logic_compare',id:nextId(),
      fields:{OP:cmp},
      inputs:{A:convertNumberExpr(getValueChild(el,'OPERAND1'),0),B:convertNumberExpr(getValueChild(el,'OPERAND2'),0)}
     };
    }
    case 'go_operator_comparison':{
     const sym=getFieldVal(el,'COMPARISON','==');
     const cmp=sym==='<'?'LT':sym==='<='?'LTE':sym==='>'?'GT':sym==='>='?'GTE':'EQ';
     return {
      type:'logic_compare',id:nextId(),
      fields:{OP:cmp},
      inputs:{A:convertNumberExpr(getValueChild(el,'OPERAND1'),0),B:convertNumberExpr(getValueChild(el,'OPERAND2'),0)}
     };
    }
    case 'go_operator_range':{
     const mapCmp=s=>s==='<='?'LTE':s==='>'?'GT':s==='>='?'GTE':'LT';
     const c1=mapCmp(getFieldVal(el,'COMPARISON1','<'));
     const c2=mapCmp(getFieldVal(el,'COMPARISON2','<'));
     const left={
      type:'logic_compare',id:nextId(),
      fields:{OP:c1},
      inputs:{A:convertNumberExpr(getValueChild(el,'NUM1'),0),B:convertNumberExpr(getValueChild(el,'NUM2'),0)}
     };
     const right={
      type:'logic_compare',id:nextId(),
      fields:{OP:c2},
      inputs:{A:convertNumberExpr(getValueChild(el,'NUM2'),0),B:convertNumberExpr(getValueChild(el,'NUM3'),0)}
     };
     return {
      type:'logic_operation',id:nextId(),
      fields:{OP:'AND'},
      inputs:{A:{block:left},B:{block:right}}
     };
    }
    case 'logic_compare':
     return {
      type:'logic_compare',id:nextId(),
      fields:{OP:getFieldVal(el,'OP','EQ')},
      inputs:{A:convertNumberExpr(getValueChild(el,'A'),0),B:convertNumberExpr(getValueChild(el,'B'),0)}
     };
    case 'go_operator_and':
    case 'operator_and':
    case 'go_operator_or':
    case 'operator_or':
    case 'go_operator_and_or':
     return {
      type:'logic_operation',id:nextId(),
      fields:{OP:(type==='go_operator_and_or'?getFieldVal(el,'CHECK','and').toLowerCase()==='or':type.endsWith('_or'))?'OR':'AND'},
      inputs:{A:convertBoolExpr(getValueChild(el,'OPERAND1')),B:convertBoolExpr(getValueChild(el,'OPERAND2'))}
     };
    case 'logic_operation':
     return {
      type:'logic_operation',id:nextId(),
      fields:{OP:getFieldVal(el,'OP','AND')},
      inputs:{A:convertBoolExpr(getValueChild(el,'A')),B:convertBoolExpr(getValueChild(el,'B'))}
     };
    case 'go_operator_not':
    case 'operator_not':
     return {
      type:'logic_negate',id:nextId(),
      inputs:{BOOL:convertBoolExpr(getValueChild(el,'OPERAND')||getValueChild(el,'BOOL'))}
     };
    case 'logic_negate':
     return {type:'logic_negate',id:nextId(),inputs:{BOOL:convertBoolExpr(getValueChild(el,'BOOL'))}};
    case 'go_variables_variable':
    case 'data_variable':
    case 'data_variable_with_checkbox':
     return {type:'variables_get',id:nextId(),fields:{VAR:{id:ensureVar(el,'VARIABLE')}}};
    case 'go_sensing_timer_value':
     return {type:'vex_timer',id:nextId()};
    case 'go_sensing_drive_heading':
    case 'go_sensing_gyro_heading':
    case 'go_sensing_drive_rotation':
    case 'go_sensing_gyro_rotation':
     return {type:'vex_drive_heading',id:nextId()};
    case 'go_sensing_drive_is_done':
     return {type:'vex_drive_is_done',id:nextId()};
    case 'go_sensing_drive_is_moving':
     return {type:'logic_negate',id:nextId(),inputs:{BOOL:{block:{type:'vex_drive_is_done',id:nextId()}}}};
    case 'go_sensing_bumper':
     return {type:'vex_bumper_pressed',id:nextId(),fields:{SIDE:'ANY'}};
    case 'go_sensing_eye_found_object':
     return {type:'vex_eye_found',id:nextId()};
    case 'go_sensing_eye_detect':{
     const rawColor=getFieldVal(el,'COLORS','red').toLowerCase();
     const color=['red','green','blue','yellow','black','white'].includes(rawColor)?rawColor:'red';
     return {type:'vex_eye_detects',id:nextId(),fields:{COLOR:color}};
    }
    case 'go_sensing_eye_brightness':
     return {type:'vex_eye_brightness',id:nextId()};
    case 'go_sensing_eye_distance':{
     const dist={type:'vex_distance',id:nextId()};
     if(/^in/i.test(getFieldVal(el,'UNITS','mm'))){
      return {type:'math_arithmetic',id:nextId(),fields:{OP:'DIVIDE'},inputs:{A:{block:dist},B:numShadow(25.4)}};
     }
     return dist;
    }
    default:
     warnOnce('Một số khối cảm biến/toán chưa hỗ trợ trong mô hình ảo ('+type+')');
     return null;
   }
  }

  function chainBlocks(list){
   if(!list.length)return null;
   for(let i=0;i<list.length-1;i++){
    list[i].next={block:list[i+1]};
   }
   return list[0];
  }

  function convertStatementList(firstEl){
   const out=[];
   let cur=firstEl;
   while(cur){
    if(cur.getAttribute('disabled')!=='true'){
     const nodes=convertStatement(cur);
     for(const n of nodes)out.push(n);
    }
    cur=getNextBlock(cur);
   }
   return chainBlocks(out);
  }

  function convertStatement(el){
   const type=el.getAttribute('type')||'';
   switch(type){
    case 'go_drivetrain_drive':{
     const dir=/^rev/i.test(getFieldVal(el,'DIRECTION','fwd'))?'REVERSE':'FORWARD';
     if(!hasDrivetrain){
      return [{type:'robot_spin_motor',id:nextId(),fields:{MOTOR:'MOTOR1',DIRECTION:dir}}];
     }
     return [{type:'vex_drive',id:nextId(),fields:{DIRECTION:dir}}];
    }
    case 'go_drivetrain_drive_for':{
     const dir=/^rev/i.test(getFieldVal(el,'DIRECTION','fwd'))?'REVERSE':'FORWARD';
     const unit=/^in/i.test(getFieldVal(el,'UNITS','mm'))?'INCHES':'MM';
     if(!hasDrivetrain){
      warnOnce('Sa bàn này dùng xe 1 động cơ · Một số lệnh Drivetrain được chuyển sang Motor1.');
      const distVal=getValueChild(el,'AMOUNT');
      const mm=distVal?Number(getFieldVal(distVal,'NUM','200')):200;
      const deg=Math.round((Number.isFinite(mm)?mm:200)*(unit==='INCHES'?25.4:1)/200*360);
      return [{type:'robot_spin_motor_for',id:nextId(),fields:{MOTOR:'MOTOR1',DIRECTION:dir,AMOUNT:deg,UNIT:'DEGREES'}}];
     }
     return [{
      type:'vex_drive_for',id:nextId(),
      fields:{DIRECTION:dir,UNIT:unit},
      inputs:{DISTANCE:convertNumberExpr(getValueChild(el,'AMOUNT'),200)}
     }];
    }
    case 'go_drivetrain_drive_until':{
     const dir=/^rev/i.test(getFieldVal(el,'DIRECTION','fwd'))?'REVERSE':'FORWARD';
     const obs=getFieldVal(el,'OBSTACLES','bumped').toLowerCase();
     const cond=obs==='object'?{type:'vex_eye_found',id:nextId()}:{type:'vex_bumper_pressed',id:nextId(),fields:{SIDE:'ANY'}};
     return [
      {type:'vex_drive',id:nextId(),fields:{DIRECTION:dir}},
      {type:'vex_wait_until',id:nextId(),inputs:{CONDITION:{block:cond}}},
      {type:'vex_stop_driving',id:nextId()}
     ];
    }
    case 'go_drivetrain_turn':{
     const dir=/^left/i.test(getFieldVal(el,'TURNDIRECTION','right'))?'LEFT':'RIGHT';
     return [{type:'vex_turn',id:nextId(),fields:{DIRECTION:dir}}];
    }
    case 'go_drivetrain_turn_for':{
     const dir=/^left/i.test(getFieldVal(el,'TURNDIRECTION','right'))?'LEFT':'RIGHT';
     return [{
      type:'vex_turn_for',id:nextId(),
      fields:{DIRECTION:dir},
      inputs:{DEGREES:convertNumberExpr(getValueChild(el,'AMOUNT'),90)}
     }];
    }
    case 'go_drivetrain_turn_to_heading':
    case 'go_drivetrain_turn_to_rotation':
     return [{
      type:'vex_turn_to_heading',id:nextId(),
      inputs:{HEADING:convertNumberExpr(getValueChild(el,'HEADING')||getValueChild(el,'ROTATION'),90)}
     }];
    case 'go_drivetrain_stop_driving':
     return [{type:hasDrivetrain?'vex_stop_driving':'robot_stop_motor',id:nextId(),...(hasDrivetrain?{}:{fields:{MOTOR:'MOTOR1'}})}];
    case 'go_drivetrain_set_drive_velocity':
     return [{
      type:hasDrivetrain?'vex_set_drive_velocity':'robot_set_motor_velocity',id:nextId(),
      ...(hasDrivetrain?{}:{fields:{MOTOR:'MOTOR1'}}),
      inputs:{PERCENT:convertNumberExpr(getValueChild(el,'VELOCITY'),50)}
     }];
    case 'go_drivetrain_set_turn_velocity':
     return [{
      type:'vex_set_turn_velocity',id:nextId(),
      inputs:{PERCENT:convertNumberExpr(getValueChild(el,'VELOCITY'),50)}
     }];
    case 'go_drivetrain_set_drive_heading':
    case 'go_drivetrain_set_drive_rotation':
     return [{
      type:'vex_set_drive_heading',id:nextId(),
      inputs:{HEADING:convertNumberExpr(getValueChild(el,'HEADING')||getValueChild(el,'ROTATION'),0)}
     }];
    case 'go_motion_spin':{
     const dir=/^rev/i.test(getFieldVal(el,'DIRECTION','fwd'))?'REVERSE':'FORWARD';
     return [{type:'robot_spin_motor',id:nextId(),fields:{MOTOR:'MOTOR1',DIRECTION:dir}}];
    }
    case 'go_motion_spin_for':{
     const dir=/^rev/i.test(getFieldVal(el,'DIRECTION','fwd'))?'REVERSE':'FORWARD';
     const unit=/^turn|^rot/i.test(getFieldVal(el,'UNITS','deg'))?'ROTATIONS':'DEGREES';
     const amtEl=getValueChild(el,'AMOUNT');
     const amt=amtEl?Number(getFieldVal(amtEl,'NUM','90')):90;
     return [{type:'robot_spin_motor_for',id:nextId(),fields:{MOTOR:'MOTOR1',DIRECTION:dir,AMOUNT:Number.isFinite(amt)?amt:90,UNIT:unit}}];
    }
    case 'go_motion_stop_motor':
     return [{type:'robot_stop_motor',id:nextId(),fields:{MOTOR:'MOTOR1'}}];
    case 'go_motion_set_motor_velocity':
     return [{type:'robot_set_motor_velocity',id:nextId(),fields:{MOTOR:'MOTOR1'},inputs:{PERCENT:convertNumberExpr(getValueChild(el,'VELOCITY'),50)}}];
    case 'go_magnet_energize':{
     const mode=/^drop/i.test(getFieldVal(el,'ACTION','boost'))?'DROP':'BOOST';
     return [{type:'vex_energize_magnet',id:nextId(),fields:{MODE:mode}}];
    }
    case 'go_control_wait':
     return [{type:'vex_wait',id:nextId(),inputs:{SECONDS:convertNumberExpr(getValueChild(el,'DURATION'),1)}}];
    case 'go_control_wait_until':
     return [{type:'vex_wait_until',id:nextId(),inputs:{CONDITION:convertBoolExpr(getValueChild(el,'CONDITION'))}}];
    case 'go_control_repeat':{
     const body=convertStatementList(getStatementChild(el,'SUBSTACK'));
     const inputs={TIMES:convertNumberExpr(getValueChild(el,'TIMES'),4)};
     if(body)inputs.DO={block:body};
     return [{type:'vex_repeat',id:nextId(),inputs}];
    }
    case 'go_control_forever':{
     const body=convertStatementList(getStatementChild(el,'SUBSTACK'));
     const inputs={};
     if(body)inputs.DO={block:body};
     return [{type:'vex_forever',id:nextId(),inputs}];
    }
    case 'go_control_repeat_until':{
     const body=convertStatementList(getStatementChild(el,'SUBSTACK'));
     const inputs={CONDITION:convertBoolExpr(getValueChild(el,'CONDITION'))};
     if(body)inputs.DO={block:body};
     return [{type:'vex_repeat_until',id:nextId(),inputs}];
    }
    case 'go_control_while':{
     const body=convertStatementList(getStatementChild(el,'SUBSTACK'));
     const inputs={CONDITION:convertBoolExpr(getValueChild(el,'CONDITION'))};
     if(body)inputs.DO={block:body};
     return [{type:'vex_while',id:nextId(),inputs}];
    }
    case 'go_control_if_then':{
     const body=convertStatementList(getStatementChild(el,'SUBSTACK'));
     const inputs={IF0:convertBoolExpr(getValueChild(el,'CONDITION'))};
     if(body)inputs.DO0={block:body};
     return [{type:'controls_if',id:nextId(),inputs}];
    }
    case 'go_control_if_then_else':{
     const body1=convertStatementList(getStatementChild(el,'SUBSTACK'));
     const body2=convertStatementList(getStatementChild(el,'SUBSTACK2'));
     const inputs={IF0:convertBoolExpr(getValueChild(el,'CONDITION'))};
     if(body1)inputs.DO0={block:body1};
     if(body2)inputs.ELSE={block:body2};
     return [{type:'controls_if',id:nextId(),extraState:{hasElse:true},inputs}];
    }
    case 'go_control_if_elseif_else':{
     const inputs={};
     const conds=directChildren(el,'value').filter(v=>/^CONDITION/i.test(v.getAttribute('name')||''));
     const stmts=directChildren(el,'statement').filter(s=>/^SUBSTACK/i.test(s.getAttribute('name')||''));
     const elseIfCount=Math.max(0,conds.length-1);
     const hasElse=stmts.length>conds.length;
     conds.forEach((cNode,idx)=>{
      const child=directChildren(cNode,'block')[0]||directChildren(cNode,'shadow')[0]||null;
      inputs['IF'+idx]=convertBoolExpr(child);
      const bodyEl=stmts[idx]?directChildren(stmts[idx],'block')[0]:null;
      const body=convertStatementList(bodyEl);
      if(body)inputs['DO'+idx]={block:body};
     });
     if(hasElse){
      const elseEl=directChildren(stmts[conds.length],'block')[0]||null;
      const elseBody=convertStatementList(elseEl);
      if(elseBody)inputs.ELSE={block:elseBody};
     }
     const extraState={};
     if(elseIfCount>0)extraState.elseIfCount=elseIfCount;
     if(hasElse)extraState.hasElse=true;
     return [{type:'controls_if',id:nextId(),...(Object.keys(extraState).length?{extraState}:{}),inputs}];
    }
    case 'go_control_stop_project':
     return [{type:'vex_stop_project',id:nextId()}];
    case 'go_sensing_reset_timer':
     return [{type:'vex_reset_timer',id:nextId()}];
    case 'go_looks_print':
     if(!hasScreen){warnOnce('Robot ảo hiện tại không có màn hình nên bỏ qua lệnh print.');return []}
     return [{type:'vex_print',id:nextId(),inputs:{TEXT:convertTextExpr(getValueChild(el,'DATA'))}}];
    case 'go_looks_clear_all_rows':
     if(!hasScreen)return [];
     return [{type:'vex_clear_screen',id:nextId()}];
    case 'go_looks_set_bumper_color':{
     if(!hasLedBumper)return [];
     const raw=getFieldVal(el,'COLORS','green').toLowerCase();
     const led=raw==='red'?'RED':(raw==='off'||raw==='none'?'OFF':'GREEN');
     return [{type:'robot_set_led_bumper',id:nextId(),fields:{SENSOR:ledBumperId,LED_COLOR:led}}];
    }
    case 'go_variables_set_variable':
    case 'data_setvariableto':
     return [{
      type:'variables_set',id:nextId(),
      fields:{VAR:{id:ensureVar(el,'VARIABLE')}},
      inputs:{VALUE:convertNumberExpr(getValueChild(el,'VALUE'),0)}
     }];
    case 'go_variables_change_variable':
    case 'data_changevariableby':
     return [{
      type:'math_change',id:nextId(),
      fields:{VAR:{id:ensureVar(el,'VARIABLE')}},
      inputs:{DELTA:convertNumberExpr(getValueChild(el,'VALUE')||getValueChild(el,'DELTA'),1)}
     }];
    case 'go_other_comment':
    case 'go_drivetrain_set_drive_stopping':
    case 'go_drivetrain_set_drive_timeout':
    case 'go_looks_set_print_color':
    case 'go_looks_set_print_precision':
    case 'go_looks_next_row':
    case 'go_sensing_eye_set_light_on':
    case 'go_sensing_eye_set_light_power':
    case 'go_sensing_eye_set_range':
    case 'go_sensing_calibrate_gyro':
     return [];
    default:
     warnOnce('Bỏ qua khối chưa hỗ trợ trong mô hình ảo: '+type);
     return [];
   }
  }

  const topBlocks=directChildren(root,'block');
  const startBlocks=topBlocks.filter(b=>b.getAttribute('type')==='go_events_when_started'&&b.getAttribute('disabled')!=='true');
  const start=startBlocks.find(b=>!!getNextBlock(b))||startBlocks[0];
  if(!start||!getNextBlock(start)){
   return {ok:false,empty:true,reason:'Hãy kéo khối lệnh vào dưới khối "when started" rồi bấm Chạy.'};
  }
  const firstStmt=convertStatementList(getNextBlock(start));
  if(!firstStmt){
   return {ok:false,empty:true,reason:warnings[0]||'Chưa có lệnh điều khiển robot nào dưới "when started".'};
  }

  const state={
   blocks:{
    languageVersion:0,
    blocks:[{type:'robot_when_started',id:nextId(),x:30,y:30,next:{block:firstStmt}}]
   },
   grid:200
  };
  if(variables.length)state.variables=variables;
  return {ok:true,state,warnings};
 }

 const instances=new Set();
 const api={
  MAPS:DEFAULT_MAPS.slice(),
  mapName,
  getCustomBoard,
  saveCustomBoard,
  openMapPicker,
  openCustomBuilder,
  translateDraft:vexGoDraftToRoboCodeState,
  create
 };
 window.brainVirtualMap=api;

 fetch('/studio/relay')
  .then(r=>r.ok?r.json():null)
  .then(data=>{
   if(!Array.isArray(data?.maps)||!data.maps.length)return;
   api.MAPS=data.maps.map(m=>({
    id:m.id,
    name:m.name||m.id,
    description:m.description||'',
    difficulty:m.difficulty||''
   }));
   for(const inst of instances)inst._refreshTitle();
   window.dispatchEvent(new Event('brain-virtual-maps-ready'));
  })
  .catch(()=>{});

 function mapName(id){
  if(id&&id.startsWith('custom-')){
   const b=getCustomBoard(id);
   if(b?.name)return b.name;
  }
  if(id==='sandbox')return 'Sân tự do (Sandbox)';
  return api.MAPS.find(m=>m.id===id)?.name||id||'01 · Đường thẳng';
 }

 const DIFF_LABELS={custom:'Tự tạo',easy:'Dễ',medium:'Trung bình',hard:'Khó',free:'Tự do / VR'};
 let pickerDialog=null;
 let builderDialog=null;

 function openCustomBuilder({onSaved}={}){
  if(builderDialog){builderDialog.close();builderDialog.remove();builderDialog=null}
  const dlg=document.createElement('dialog');
  dlg.className='vmap-builder-dialog';
  dlg.setAttribute('aria-label','Tự tạo sa bàn 3D');

  const head=document.createElement('div');
  head.className='vmap-picker-head';
  const h2=document.createElement('strong');
  h2.textContent='Tự tạo sa bàn 3D';
  const closeBtn=document.createElement('button');
  closeBtn.type='button';
  closeBtn.className='vmap-picker-close';
  closeBtn.textContent='Đóng ×';
  closeBtn.onclick=()=>dlg.close();
  head.append(h2,closeBtn);

  const iframe=document.createElement('iframe');
  iframe.className='vmap-builder-frame';
  iframe.title='Trình tạo sa bàn 3D';
  iframe.src='/challenges/custom?embed=1';

  const beforeIds=new Set(Object.keys(readCustomFields()));
  const onMsg=e=>{
   if(e.origin!==location.origin||e.source!==iframe.contentWindow)return;
   if(e.data?.channel!=='mx-field')return;
   if(e.data.escape){dlg.close();return}
   if(e.data.board){
    const preview=captureBuilderPreview(iframe);
    const all=readCustomFields();
    let savedId=Object.keys(all).find(k=>!beforeIds.has(k)&&/^custom-[a-f0-9-]{36}$/.test(k));
    const board={...(savedId?all[savedId]:e.data.board),...(preview?{preview}:{})};
    if(!savedId)savedId='custom-'+makeUuid();
    saveCustomBoard(savedId,board);
    dlg.close();
    onSaved?.(savedId,board);
   }
  };
  window.addEventListener('message',onMsg);
  dlg.addEventListener('close',()=>{
   window.removeEventListener('message',onMsg);
   iframe.src='about:blank';
   dlg.remove();
   if(builderDialog===dlg)builderDialog=null;
  });
  dlg.append(head,iframe);
  document.body.append(dlg);
  builderDialog=dlg;
  dlg.showModal();
 }

 function openMapPicker({currentId='straight',title='Chọn sa bàn mô hình ảo',onPick}={}){
  if(pickerDialog){pickerDialog.close();pickerDialog.remove();pickerDialog=null}
  const dlg=document.createElement('dialog');
  dlg.className='vmap-picker-dialog';
  dlg.setAttribute('aria-label',title);

  const head=document.createElement('div');
  head.className='vmap-picker-head';
  const h2=document.createElement('strong');
  h2.textContent=title;
  const search=document.createElement('input');
  search.type='search';
  search.className='vmap-picker-search';
  search.placeholder='Tìm tên sa bàn…';
  search.setAttribute('aria-label','Tìm sa bàn');
  const createBtn=document.createElement('button');
  createBtn.type='button';
  createBtn.className='vmap-picker-create';
  createBtn.textContent='＋ Tự tạo sa bàn';
  createBtn.onclick=()=>{
   dlg.close();
   openCustomBuilder({
    onSaved:(newId,board)=>{
     onPick?.(newId,board);
    }
   });
  };
  const closeBtn=document.createElement('button');
  closeBtn.type='button';
  closeBtn.className='vmap-picker-close';
  closeBtn.textContent='Đóng ×';
  closeBtn.onclick=()=>dlg.close();
  head.append(h2,search,createBtn,closeBtn);

  const filters=document.createElement('div');
  filters.className='vmap-picker-filters';
  let activeDiff=currentId&&currentId.startsWith('custom-')?'custom':'all';
  const customCount=getCustomMaps().length;
  const diffDefs=[
   ['all','Tất cả'],
   ['easy','Dễ'],
   ['medium','Trung bình'],
   ['hard','Khó'],
   ['free','Tự do / VR'],
   ['custom','Sa bàn đã tạo'+(customCount?' ('+customCount+')':'')]
  ];
  for(const [id,label] of diffDefs){
   const btn=document.createElement('button');
   btn.type='button';
   btn.dataset.diff=id;
   if(id==='custom')btn.className='vmap-filter-custom';
   btn.textContent=label;
   btn.setAttribute('aria-pressed',String(id===activeDiff));
   btn.onclick=()=>{
    activeDiff=id;
    for(const b of filters.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.diff===activeDiff));
    renderGrid();
   };
   filters.append(btn);
  }

  const body=document.createElement('div');
  body.className='vmap-picker-body';
  const grid=document.createElement('div');
  grid.className='vmap-picker-grid';
  body.append(grid);

  function updateCustomTabLabel(){
   const btn=filters.querySelector('button[data-diff="custom"]');
   if(!btn)return;
   const c=getCustomMaps().length;
   btn.textContent='Sa bàn đã tạo'+(c?' ('+c+')':'');
  }

  function renderGrid(){
   const q=search.value.trim().toLowerCase();
   const source=activeDiff==='custom'?getCustomMaps():api.MAPS;
   const list=source.filter(m=>{
    if(activeDiff!=='all'&&activeDiff!=='custom'&&(m.difficulty||'free')!==activeDiff)return false;
    if(q&&!(m.name||'').toLowerCase().includes(q)&&!(m.description||'').toLowerCase().includes(q)&&!m.id.toLowerCase().includes(q))return false;
    return true;
   });
   if(!list.length){
    grid.innerHTML=activeDiff==='custom'
     ?'<p class="vmap-picker-empty">Chưa có sa bàn tự tạo nào. Bấm <b>＋ Tự tạo sa bàn</b> ở góc trên để thiết kế sa bàn riêng.</p>'
     :'<p class="vmap-picker-empty">Không tìm thấy sa bàn phù hợp.</p>';
    return;
   }
   const frag=document.createDocumentFragment();
   for(const m of list){
    const card=document.createElement('div');
    card.role='button';
    card.tabIndex=0;
    card.className='vmap-picker-card'+(m.id===currentId?' active':'');
    const pick=()=>{
     dlg.close();
     onPick?.(m.id,m.customBoard);
    };
    card.onclick=e=>{
     if(e.target.closest('.vmap-picker-del'))return;
     pick();
    };
    card.onkeydown=e=>{
     if(e.key==='Enter'||e.key===' '){e.preventDefault();pick()}
    };

    const thumb=document.createElement('div');
    thumb.className='vmap-picker-thumb';
    if(m.difficulty==='custom'&&m.customBoard){
     if(typeof m.customBoard.preview==='string'&&m.customBoard.preview.startsWith('data:image/')){
      const img=document.createElement('img');
      img.src=m.customBoard.preview;
      img.alt=m.name;
      thumb.append(img);
     }else{
      thumb.append(renderCustomThumb(m.customBoard));
     }
     const del=document.createElement('button');
     del.type='button';
     del.className='vmap-picker-del';
     del.textContent='✕';
     del.title='Xóa sa bàn "'+m.name+'"';
     del.setAttribute('aria-label','Xóa sa bàn '+m.name);
     del.onclick=e=>{
      e.stopPropagation();
      if(!confirm('Xóa sa bàn tự tạo "'+m.name+'"?'))return;
      deleteCustomBoard(m.id);
      updateCustomTabLabel();
      renderGrid();
     };
     thumb.append(del);
    }else{
     const img=document.createElement('img');
     img.src='/blocky/previews/'+encodeURIComponent(m.id)+'.webp';
     img.alt=m.name;
     img.loading='lazy';
     img.decoding='async';
     img.onerror=()=>{
      img.remove();
      const ph=document.createElement('span');
      ph.className='vmap-picker-ph';
      ph.textContent='🗺 '+m.name;
      thumb.append(ph);
     };
     thumb.append(img);
    }

    if(m.difficulty&&DIFF_LABELS[m.difficulty]){
     const tag=document.createElement('span');
     tag.className='vmap-picker-tag vmap-tag-'+m.difficulty;
     tag.textContent=DIFF_LABELS[m.difficulty];
     thumb.append(tag);
    }
    if(m.id===currentId){
     const cur=document.createElement('span');
     cur.className='vmap-picker-cur';
     cur.textContent='Đang chọn';
     thumb.append(cur);
    }

    const info=document.createElement('div');
    info.className='vmap-picker-info';
    const nameEl=document.createElement('strong');
    nameEl.textContent=m.name;
    info.append(nameEl);
    if(m.description){
     const desc=document.createElement('p');
     desc.textContent=m.description;
     info.append(desc);
    }

    card.append(thumb,info);
    frag.append(card);
   }
   grid.replaceChildren(frag);
  }

  search.addEventListener('input',renderGrid);
  dlg.append(head,filters,body);
  dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
  dlg.addEventListener('close',()=>{dlg.remove();if(pickerDialog===dlg)pickerDialog=null});
  document.body.append(dlg);
  pickerDialog=dlg;
  renderGrid();
  dlg.showModal();
  search.focus();
 }

 function create(options={}){
  const isStudent=options.role==='student';
  let visible=false;
  let expanded=false;
  let minimized=false;
  let mapId='straight';
  let loadedMap='';
  let running=false;
  let runWaitTimer=null;
  let runWatchTimer=null;
  let bootWatchTimer=null;
  let toastTimer=null;
  let runEpoch=0;

  const win=document.createElement('div');
  win.className='vmap-win';
  win.hidden=true;
  win.setAttribute('role','region');
  win.setAttribute('aria-label','Sa bàn RoboCode ảo');

  const head=document.createElement('div');
  head.className='vmap-head';

  const titleWrap=document.createElement('div');
  titleWrap.className='vmap-title';
  const badge=document.createElement('span');
  badge.className='vmap-badge';
  badge.textContent='🗺 RoboCode';
  const mapLabel=document.createElement('strong');
  mapLabel.className='vmap-map-name';
  mapLabel.textContent=mapName(mapId);
  titleWrap.append(badge,mapLabel);

  const actions=document.createElement('div');
  actions.className='vmap-actions';

  const playBtn=document.createElement('button');
  playBtn.type='button';
  playBtn.className='vmap-icon-btn vmap-play-btn';
  playBtn.textContent='▶';
  playBtn.title='Chạy trên sa bàn 3D';
  playBtn.setAttribute('aria-label','Chạy trên sa bàn 3D');
  playBtn.onclick=()=>ctrl.run();

  const stopMiniBtn=document.createElement('button');
  stopMiniBtn.type='button';
  stopMiniBtn.className='vmap-icon-btn vmap-stop-btn';
  stopMiniBtn.textContent='■';
  stopMiniBtn.title='Dừng robot ảo';
  stopMiniBtn.setAttribute('aria-label','Dừng robot ảo');
  stopMiniBtn.onclick=()=>ctrl.stop();

  const resetBtn=document.createElement('button');
  resetBtn.type='button';
  resetBtn.className='vmap-icon-btn';
  resetBtn.textContent='↺';
  resetBtn.title='Đặt lại vị trí robot';
  resetBtn.setAttribute('aria-label','Đặt lại vị trí robot');
  resetBtn.onclick=()=>ctrl.reset();

  const openFull=document.createElement('a');
  openFull.className='vmap-icon-btn';
  openFull.target='_blank';
  openFull.rel='noopener';
  openFull.textContent='↗';
  openFull.title='Mở RoboCode toàn màn hình';
  openFull.setAttribute('aria-label','Mở RoboCode toàn màn hình');
  if(isStudent)openFull.hidden=true;

  const expandBtn=document.createElement('button');
  expandBtn.type='button';
  expandBtn.className='vmap-icon-btn';
  expandBtn.textContent='⤢';
  expandBtn.title='Phóng to / Thu nhỏ cửa sổ';
  expandBtn.setAttribute('aria-label','Phóng to / Thu nhỏ cửa sổ');
  expandBtn.onclick=()=>{
   expanded=!expanded;
   minimized=false;
   syncWindowState();
  };

  const minBtn=document.createElement('button');
  minBtn.type='button';
  minBtn.className='vmap-icon-btn';
  minBtn.textContent='−';
  minBtn.title='Thu gọn / Mở lại bản đồ';
  minBtn.setAttribute('aria-label','Thu gọn / Mở lại bản đồ');
  minBtn.onclick=()=>{
   minimized=!minimized;
   syncWindowState();
  };

  if(isStudent)actions.append(resetBtn,expandBtn,minBtn);
  else actions.append(playBtn,stopMiniBtn,resetBtn,openFull,expandBtn,minBtn);
  head.append(titleWrap,actions);

  const stage=document.createElement('div');
  stage.className='vmap-stage';

  const iframe=document.createElement('iframe');
  iframe.className='vmap-frame';
  iframe.title='Sa bàn RoboCode 3D';
  iframe.allow='fullscreen';

  const toast=document.createElement('div');
  toast.className='vmap-toast';
  toast.setAttribute('role','status');
  toast.hidden=true;

  const errOverlay=document.createElement('div');
  errOverlay.className='vmap-err-overlay';
  errOverlay.hidden=true;
  errOverlay.innerHTML='<strong>Chưa khởi tạo được sân 3D</strong><p>Kiểm tra kết nối mạng hoặc thử tải lại sa bàn.</p><button type="button">↻ Tải lại sân 3D</button>';
  errOverlay.querySelector('button').onclick=()=>{
   errOverlay.hidden=true;
   loadedMap='';
   loadIframeIfNeeded();
  };

  stage.append(iframe,toast,errOverlay);
  win.append(head,stage);
  document.body.append(win);

  function showToast(text,kind='info',ms=3600){
   clearTimeout(toastTimer);
   if(!text){toast.hidden=true;return}
   toast.textContent=text;
   toast.dataset.kind=kind;
   toast.hidden=false;
   if(ms>0)toastTimer=setTimeout(()=>{toast.hidden=true},ms);
  }

  function getHub(){
   try{return iframe.contentWindow?.mxBrainHub||null}
   catch{return null}
  }

  function clearRunTimers(){
   clearTimeout(runWaitTimer);runWaitTimer=null;
   clearInterval(runWatchTimer);runWatchTimer=null;
  }

  function setRunningState(next,reason){
   const changed=running!==next;
   running=next;
   if(changed||reason)options.onStateChange?.(next?'running':(reason||'idle'));
  }

  function startBootWatch(){
   clearInterval(bootWatchTimer);
   errOverlay.hidden=true;
   const startedAt=Date.now();
   bootWatchTimer=setInterval(()=>{
    if(!visible){clearInterval(bootWatchTimer);bootWatchTimer=null;return}
    const hub=getHub();
    if(hub?.ready?.()){
     clearInterval(bootWatchTimer);bootWatchTimer=null;
     errOverlay.hidden=true;
     return;
    }
    try{
     const doc=iframe.contentDocument;
     const bootErr=doc?.getElementById('boot-shell')?.classList?.contains('has-error');
     const simErr=hub?.status?.()==='error'&&/khởi tạo sân chơi|playground/i.test(hub.error?.()||'');
     if(bootErr||simErr){
      clearInterval(bootWatchTimer);bootWatchTimer=null;
      errOverlay.hidden=false;
      return;
     }
    }catch{}
    if(Date.now()-startedAt>18000){
     clearInterval(bootWatchTimer);bootWatchTimer=null;
     errOverlay.hidden=false;
    }
   },400);
  }

  // Draggable by header (clamped inside viewport)
  let drag=null;
  head.addEventListener('pointerdown',e=>{
   if(e.target.closest('button,a'))return;
   const rect=win.getBoundingClientRect();
   drag={dx:e.clientX-rect.left,dy:e.clientY-rect.top,w:rect.width,h:rect.height};
   win.style.right='auto';
   win.style.bottom='auto';
   win.style.left=rect.left+'px';
   win.style.top=rect.top+'px';
   head.setPointerCapture?.(e.pointerId);
  });
  head.addEventListener('pointermove',e=>{
   if(!drag)return;
   const x=Math.max(6,Math.min(window.innerWidth-drag.w-6,e.clientX-drag.dx));
   const y=Math.max(6,Math.min(window.innerHeight-drag.h-6,e.clientY-drag.dy));
   win.style.left=x+'px';
   win.style.top=y+'px';
  });
  const endDrag=()=>{drag=null};
  head.addEventListener('pointerup',endDrag);
  head.addEventListener('pointercancel',endDrag);
  const clampWin=()=>{
   if(!visible||win.style.left===''||win.style.left==='auto')return;
   const rect=win.getBoundingClientRect();
   const x=Math.max(6,Math.min(window.innerWidth-rect.width-6,rect.left));
   const y=Math.max(6,Math.min(window.innerHeight-rect.height-6,rect.top));
   win.style.left=x+'px';
   win.style.top=y+'px';
  };
  window.addEventListener('resize',clampWin);

  function syncWindowState(){
   win.classList.toggle('expanded',expanded&&!minimized);
   win.classList.toggle('minimized',minimized);
   expandBtn.textContent=expanded?'⤡':'⤢';
   minBtn.textContent=minimized?'+':'−';
  }

  function loadIframeIfNeeded(){
   if(!visible)return;
   const target=mapId||'straight';
   openFull.href='/blocky?challenge='+encodeURIComponent(target);
   mapLabel.textContent=mapName(target);
   mapLabel.title=mapLabel.textContent;
   if(loadedMap!==target){
    loadedMap=target;
    clearRunTimers();
    setRunningState(false,'idle');
    showToast('');
    iframe.src='/blocky/index.html?challenge='+encodeURIComponent(target)+'&stageOnly=1';
    startBootWatch();
   }
  }

  function clickRoboCodeControl(selector){
   try{
    const btn=iframe.contentDocument?.querySelector(selector);
    if(btn&&!btn.disabled){btn.click();return true}
   }catch{}
   return false;
  }

  function startRunWatcher(epoch){
   clearInterval(runWatchTimer);
   let idleStreak=0;
   const startedAt=Date.now();
   runWatchTimer=setInterval(()=>{
    if(!visible||epoch!==runEpoch){clearInterval(runWatchTimer);runWatchTimer=null;return}
    const hub=getHub();
    if(!hub){
     const stopBtn=iframe.contentDocument?.querySelector('button[title="Dừng"]');
     if(stopBtn&&stopBtn.disabled&&Date.now()-startedAt>450){
      clearInterval(runWatchTimer);runWatchTimer=null;
      setRunningState(false,'idle');
     }
     return;
    }
    const isNowRunning=!!hub.running?.();
    if(isNowRunning){
     idleStreak=0;
     return;
    }
    // Wait briefly so React commits 'running' state after At.run()
    if(Date.now()-startedAt<400)return;
    if(++idleStreak>=2){
     clearInterval(runWatchTimer);runWatchTimer=null;
     const st=hub.status?.();
     const errMsg=hub.error?.();
     if(st==='error'&&errMsg)showToast(errMsg,'error',5000);
     else if(st==='complete')showToast('Hoàn thành nhiệm vụ trên sa bàn!','ok',3500);
     setRunningState(false,st==='error'?'error':'idle');
    }
   },200);
  }

  function executeRun(epoch,deadline){
   if(!visible||epoch!==runEpoch)return;
   const hub=getHub();
   if(!hub||!hub.ready?.()){
    if(Date.now()<deadline){
     showToast('Đang khởi động sa bàn 3D…','info',0);
     runWaitTimer=setTimeout(()=>executeRun(epoch,deadline),180);
     return;
    }
    if(clickRoboCodeControl('button.run-button')){
     showToast('');
     setRunningState(true);
     startRunWatcher(epoch);
    }else{
     showToast('Sa bàn 3D chưa sẵn sàng. Hãy chờ giây lát rồi bấm Chạy lại.','error',4000);
     setRunningState(false,'error');
    }
    return;
   }

   errOverlay.hidden=true;
   try{hub.stop?.()}catch{}
   try{hub.reset?.()}catch{}

   let draft=null;
   try{draft=options.getDraft?.()||null}catch{}
   if(draft){
    const translated=vexGoDraftToRoboCodeState(draft,hub.robot?.());
    if(!translated.ok){
     showToast(translated.reason||'Không đọc được khối lệnh.','warn',4000);
     setRunningState(false,'idle');
     return;
    }
    const loaded=hub.loadWorkspace?.(translated.state);
    if(!loaded){
     showToast('Không nạp được khối lệnh vào mô hình 3D.','error',4000);
     setRunningState(false,'error');
     return;
    }
    if(translated.warnings?.length){
     showToast(translated.warnings[0],'warn',4200);
    }else{
     showToast('');
    }
   }else{
    showToast('');
   }

   let res;
   try{res=hub.run?.()}catch(err){res={status:'error',message:err?.message||'Lỗi khi chạy mô hình ảo'}}
   if(res?.status==='started'){
    setRunningState(true);
    startRunWatcher(epoch);
    return;
   }
   if(res?.status==='blocked'&&(res.reason==='simulator'||res.reason==='workspace')&&Date.now()<deadline){
    runWaitTimer=setTimeout(()=>executeRun(epoch,deadline),220);
    return;
   }
   if(res?.status==='error'){
    showToast(res.message||hub.error?.()||'Không thể chạy chương trình trên robot này.','error',5000);
    setRunningState(false,'error');
    return;
   }
   // Fallback if hub.run returned undefined
   if(clickRoboCodeControl('button.run-button')){
    setRunningState(true);
    startRunWatcher(epoch);
   }else{
    showToast('Chưa thể chạy lúc này. Hãy thử Đặt lại rồi bấm Chạy.','warn',3500);
    setRunningState(false,'idle');
   }
  }

  const ctrl={
   setVisible(show){
    const next=!!show;
    if(visible===next){
     if(visible)loadIframeIfNeeded();
     return;
    }
    visible=next;
    win.hidden=!visible;
    if(visible){
     loadIframeIfNeeded();
    }else{
     runEpoch++;
     clearRunTimers();
     clearInterval(bootWatchTimer);bootWatchTimer=null;
     setRunningState(false,'idle');
     loadedMap='';
     errOverlay.hidden=true;
     showToast('');
     iframe.src='about:blank';
    }
   },
   setMap(id,customBoard){
    const next=id||'straight';
    if(customBoard&&next.startsWith('custom-'))saveCustomBoard(next,customBoard);
    if(mapId===next&&loadedMap===next&&!customBoard)return;
    mapId=next;
    mapLabel.textContent=mapName(mapId);
    mapLabel.title=mapLabel.textContent;
    openFull.href='/blocky?challenge='+encodeURIComponent(mapId);
    if(visible){
     if(customBoard)loadedMap='';
     loadIframeIfNeeded();
    }
   },
   run(){
    if(!visible){
     visible=true;
     win.hidden=false;
     loadIframeIfNeeded();
    }
    if(minimized){
     minimized=false;
     syncWindowState();
    }
    clearRunTimers();
    const epoch=++runEpoch;
    executeRun(epoch,Date.now()+10000);
   },
   stop(){
    runEpoch++;
    clearRunTimers();
    const hub=getHub();
    if(hub?.stop){
     try{hub.stop()}catch{}
    }else{
     clickRoboCodeControl('button[title="Dừng"],button.stop-button');
    }
    showToast('Đã dừng mô hình ảo','info',1800);
    setRunningState(false,'stopped');
   },
   reset(){
    runEpoch++;
    clearRunTimers();
    const hub=getHub();
    if(hub?.ready?.()&&hub.reset){
     try{hub.stop?.();hub.reset()}catch{}
     showToast('Đã đặt lại vị trí robot','info',1600);
     setRunningState(false,'idle');
     return;
    }
    loadedMap='';
    setRunningState(false,'idle');
    loadIframeIfNeeded();
   },
   isRunning(){
    const hub=getHub();
    if(hub?.running)return !!hub.running();
    return running;
   },
   getMapId(){return mapId},
   _refreshTitle(){
    mapLabel.textContent=mapName(mapId);
    mapLabel.title=mapLabel.textContent;
   },
   destroy(){
    visible=false;
    runEpoch++;
    clearRunTimers();
    clearInterval(bootWatchTimer);bootWatchTimer=null;
    clearTimeout(toastTimer);toastTimer=null;
    window.removeEventListener('resize',clampWin);
    running=false;
    instances.delete(ctrl);
    iframe.src='about:blank';
    win.remove();
   }
  };

  instances.add(ctrl);
  return ctrl;
 }
})();
