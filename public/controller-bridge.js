(function () {
  'use strict';
  function createPortMonitor(isOnline,clock){
    const samples=new Map(),lastResponse=new Map();
    let eyeTime=-Infinity,lastSensor,eyeResponse=false;
    function reset(){samples.clear();eyeTime=-Infinity;lastSensor=undefined;eyeResponse=false}
    function update(sensor,status){
      if(!isOnline()){reset();return}
      // A port event reuses the last optical sample. Never refresh Eye from that cache.
      if(sensor!==lastSensor){
        lastSensor=sensor;
        eyeTime=Number.isFinite(sensor?.proximity)?clock():-Infinity;
        eyeResponse=[sensor?.brightness,sensor?.hue,sensor?.proximity].some(v=>Number.isFinite(v)&&v>0);
      }
      if(!Array.isArray(status?.ports))return;
      for(const p of status.ports){
        const id=p?.portNumber;
        if(!Number.isInteger(id)||id<0||id>3)continue;
        const old=samples.get(id);
        const changed=!old||old.type!==p.deviceID||old.count!==p.updateCounter||old.position!==p.position||old.velocity!==p.velocity||old.state!==p.state||old.flags!==p.flags;
        const now=clock();
        const same=old&&old.type===p.deviceID&&now-old.time<=1500;
        // GO reports the configured protocol even on an empty port.
        // Use input changes only. PWM and the update counter are not device identification.
        let evidence=same?old.evidence:undefined;
        if(p.deviceID===32){
          if(p.flags&63)evidence=undefined;
          else if(same&&changed&&Number.isFinite(p.position)&&Number.isFinite(old.position)
            &&p.position!==old.position&&p.updateCounter!==old.count)evidence=now;
        }else if(p.deviceID===128&&same&&changed&&p.state!=null&&old.state!=null
            &&!!old.state!==!!p.state&&p.updateCounter!==old.count)evidence=now;
        if(evidence!==undefined&&lastResponse.get(id)?.tick!==evidence){
          lastResponse.set(id,{tick:evidence,at:Date.now(),kind:p.deviceID===32?'Motor':'Bumper'});
        }
        samples.set(id,{type:p.deviceID,count:p.updateCounter,time:changed?now:old.time,
          position:p.position,velocity:p.velocity,state:p.state,flags:p.flags,evidence});
      }
    }
    function read(){
      if(!isOnline()){reset();return []}
      return [0,1,2,3].map(i=>{
        const p=samples.get(i);
        if(!p||clock()-p.time>1500)return 'Chờ tín hiệu';
        if(p.type===32){
          if(p.flags&4)return 'Cảnh báo · Quá dòng';
          if(p.flags&48)return 'Cảnh báo · Kiểm tra kẹt trục';
          if(p.flags&2)return 'Cảnh báo · Kiểm tra thiết bị và dây';
          if(p.flags&1)return 'Cảnh báo · Quá thời gian phản hồi';
        }
        if(p.evidence===undefined||clock()-p.evidence>5000)return 'Chưa xác định';
        if(p.type===32)return 'Motor · '+p.position+'° · '+(clock()-p.evidence<600?'Góc thay đổi':'Vừa có tín hiệu');
        if(p.type===128)return 'Bumper · '+(p.state?'đang nhấn':'đã nhả');
        return 'Chưa xác định';
      });
    }
    function eye(data){
      if(!isOnline()){eyeTime=-Infinity;return null}
      if(!data||!eyeResponse||clock()-eyeTime>1500)return null;
      const object=!!data.foundObject;
      const color=!object?'':data.detectsRed?'red':data.detectsGreen?'green':data.detectsBlue?'blue':'';
      return {object,color,proximity:lastSensor.proximity,brightness:lastSensor.brightness};
    }
    function diagnostics(){
      return [0,1,2,3].map(i=>{
        const p=samples.get(i);
        return {last:lastResponse.get(i),fresh:!!(isOnline()&&p&&clock()-p.time<=1500)};
      });
    }
    return {update,read,eye,reset,diagnostics};
  }
  const requireModule = window.__vexStudioRequire;
  delete window.__vexStudioRequire;
  if (!requireModule) return;
  const B = requireModule('./src/Blockly/BlocklyAccess.ts').Blockly;
  const controllers = requireModule('./src/Blockly/BlocklyController.ts');
  const hardware = requireModule('./src/HardwareInterface/HWInterface.ts');
  const interpreter = requireModule('./src/jsinterpreter/vexcodejsinterpreter.ts').JSInterpreter;
  const codeGen = requireModule('./src/codeGen.ts');
  const config = requireModule('./src/RobotConfiguration/Manager/RobotConfigManager.ts');
  let stopGeneration=0;
  let hw = null, enabled = false, pending = false, stopUntil = 0, assignedKeys = new Set();
  hardware.getInterface().then(value => { hw = value; }).catch(console.error);
  const workspace = () => controllers.getCurrentMainController()?.blocklyWorkspace;


  // VEXcode GO device toolbox. Move native entries, including their shadows,
  // without loading or serializing the student's workspace.
  if (new URLSearchParams(location.search).has('brainBay')) {
    // Leave room for pointed reporter blocks. Blockly uses this margin for
    // both SVG layout and drag targets, in workspace units before zoom.
    B.VerticalFlyout.prototype.MARGIN = 16;
    const classic = B.Blocks.goToolbox;
    const modern = () => document.documentElement.classList.contains('go-modern');
    // GO 4.68.1.63, expanded Logic layout. Only block IDs, no vendor runtime.
    const palette = {
      drivetrain: ["go_drivetrain_drive", "go_drivetrain_drive_for", "go_drivetrain_drive_until", "go_drivetrain_turn", "go_drivetrain_turn_for", "go_drivetrain_turn_to_heading", "go_drivetrain_turn_to_rotation", "go_drivetrain_stop_driving", "go_drivetrain_set_drive_velocity", "go_drivetrain_set_turn_velocity", "go_drivetrain_set_drive_stopping", "go_drivetrain_set_drive_timeout", "go_drivetrain_set_drive_heading", "go_drivetrain_set_drive_rotation", "go_sensing_drive_is_done", "go_sensing_drive_heading", "go_sensing_drive_rotation", "go_sensing_drive_velocity"],
      motion: ["go_motion_spin", "go_motion_spin_for", "go_motion_spin_to_position", "go_motion_stop_motor", "go_motion_set_motor_position", "go_motion_set_motor_velocity", "go_motion_set_motor_stopping", "go_motion_set_motor_torque", "go_motion_set_motor_timeout", "go_sensing_motor_is_done", "go_sensing_motor_is_spinning", "go_sensing_motor_position", "go_sensing_motor_velocity", "go_sensing_motor_current"],
      magnet: ["go_magnet_energize"],
      leds: ["go_looks_set_bumper_color", "go_looks_set_bumper_brightness", "go_sensing_bumper"],
      inertial: ["go_sensing_calibrate_gyro", "go_sensing_set_gyro_heading", "go_sensing_set_gyro_rotation", "go_sensing_gyro_heading", "go_sensing_gyro_rotation", "go_sensing_acceleration"],
      inertialDrive: ["go_sensing_crash", "go_sensing_acceleration"],
      eye: ["go_sensing_eye_set_light_on", "go_sensing_eye_set_range", "go_sensing_eye_set_light_power", "go_sensing_eye_found_object", "go_sensing_eye_detect", "go_sensing_eye_brightness", "go_sensing_eye_hue"],
      console: ["go_looks_print", "go_looks_set_print_precision", "go_looks_clear_all_rows", "go_looks_next_row", "go_looks_set_print_color"],
      control: ["go_control_wait", "go_control_wait_until", "go_control_repeat", "go_control_forever", "go_control_repeat_until", "go_control_while", "go_control_if_then", "go_control_if_then_else", "go_control_if_elseif_else", "go_control_break", "go_control_stop_project"],
      timer: ["go_sensing_reset_timer", "go_sensing_timer_value", "go_events_when_timer"],
      events: ["go_events_when_started", "go_events_when_broadcasted", "go_events_broadcast", "go_events_broadcast_and_wait"],
      operators: ["go_operator_math", "go_operator_comparison", "go_operator_and_or", "go_operator_not", "go_operator_range", "go_operator_random", "go_operator_round", "go_operator_function", "go_operator_remainder", "go_operator_join", "go_operator_find", "go_operator_length", "go_operator_contains", "go_operator_convert"],
      comments: ["go_other_comment"],
      data: [],
      more: [],
    };
    // Android 4.68 light theme. A sensor reporter inherits its device colour.
    const colors = {
      drivetrain:['#77b2ff','#A1C2FD','#5a85bb'],
      motion:['#a8bcf6','#cad6f8','#7d8cb5'],
      leds:['#f18d8d','#FC9292','#b36a6b'],
      inertial:['#73c7ca','#CCF1FB','#589395'],
      console:['#b3adf2','#cfcdf5','#8482b1'],
      control:['#f1ae34','#F8CE8E','#b38136'],
      events:['#F2CD16','#FFE046','#b4982e'],
      operators:['#4AD367','#95ECA8','#3e9c53'],
      data:['#F2A579','#FB9C57','#b37b5e'],
      more:['#df93ad','#EE98BA','#a56e81'],
      comments:['#C6C6C6','#DCDCDC','#939393']
    };
    colors.magnet = colors.motion;
    colors.eye = colors.timer = colors.inertialDrive = colors.inertial;
    const byType = new Map();
    for (const [id,types] of Object.entries(palette)) {
      for (const type of types) byType.set(type,colors[id]);
    }
    byType.set('go_events_when_timer',colors.events);
    function colorBlock(block) {
      const svg = block.getSvgRoot();
      if (!svg || block.isShadow()) return;
      const family = block.getStyleName?.()?.split('_')[0];
      const style = byType.get(block.type) || colors[({myblocks:'more',comment:'comments',sensing:'inertial',event:'events'})[family] || family];
      if (!style) return;
      svg.style.setProperty('--go-fill',style[0]);
      svg.style.setProperty('--go-field',style[1]);
      svg.style.setProperty('--go-edge',style[2]);
    }
    // Blockly mounts the floating menu outside the SVG. Resolve its palette
    // from the same block as the field, including fields on shadow inputs.
    const dropdown = B.DropDownDiv;
    const showField = dropdown.showPositionedByField;
    dropdown.showPositionedByField = function (field,...args) {
      if (modern() && field instanceof B.FieldDropdown) {
        const source = field.getSourceBlock();
        const owner = source?.isShadow() ? source.getParent() : source;
        const style = owner?.getSvgRoot()?.style;
        const fill = style?.getPropertyValue('--go-fill');
        const edge = style?.getPropertyValue('--go-edge');
        if (fill && edge) dropdown.setColour(fill,edge);
      }
      return showField.call(this,field,...args);
    };
    const initSvg = B.BlockSvg.prototype.initSvg;
    B.BlockSvg.prototype.initSvg = function (...args) {
      const result = initSvg.apply(this,args);
      colorBlock(this);
      return result;
    };
    const gaps = new Set(['go_drivetrain_turn','go_drivetrain_stop_driving','go_motion_stop_motor',
      'go_sensing_motor_position','go_control_repeat','go_control_if_then','go_control_break',
      'go_events_when_broadcasted','go_operator_and_or','go_operator_random','go_operator_join']);
    function spacer(docForToolbox,gap) {
      const sep = docForToolbox.createElement('sep');
      sep.setAttribute('gap',String(gap));
      return sep;
    }
    const titles = {leds:'LED', inertial:'Inertial', eye:'Eye', console:'Console', timer:'Timer', events:'Events'};
    // GO 4.68 operator shapes. Only expose native execution for existing aliases.
    const number = (name, value='') => ({name,value,shadow:'math_number'});
    const string = (name, value='apple') => ({name,value,shadow:'text'});
    const menu = (name,options) => ({type:'field_dropdown',name,options});
    const comparisons = [['<','<'],['≤','<='],['>','>'],['≥','>=']];
    const operatorForms = {
      math: ['%1 %2 %3','number',number('NUM1'),menu('MATH',[['+','+'],['−','-'],['×','*'],['÷','/']]),number('NUM2')],
      comparison: ['%1 %2 %3','boolean',number('OPERAND1',0),menu('COMPARISON',[['=','=='],...comparisons]),number('OPERAND2',50)],
      and_or: ['%1 %2 %3','boolean',{name:'OPERAND1'},menu('CHECK',[['and','and'],['or','or']]),{name:'OPERAND2'}],
      range: ['%1 %2 %3 %4 %5','boolean',number('NUM1',0),menu('COMPARISON1',comparisons),number('NUM2',0),menu('COMPARISON2',comparisons),number('NUM3',0)],
      join: ['join %1 %2','string',string('STRING1'),string('STRING2','banana')],
      find: ['letter %1 of %2','string',number('INDEX',1),string('STRING')],
      length: ['length of %1','number',string('STRING')],
      contains: ['%1 contains %2?','boolean',string('STRING1'),string('STRING2','a')],
      convert: ['convert %1 to %2','string',number('VALUE',0),menu('TYPE',[['text','TEXT'],['number','NUMBER']])],
      round468: ['round %1 to %2 decimal places','number',number('NUM'),{...number('DECIMAL',0),shadow:'math_whole_number'}]
    };
    const forms = new Map();
    for (const [key,[message0,output,...args]] of Object.entries(operatorForms)) {
      const type = 'go_operator_'+key;
      const args0 = args.map(arg=>arg.type ? arg : {
        type:'input_value',name:arg.name,check:arg.shadow ? ['Number','String'] : 'Boolean'
      });
      B.Blocks[type] = {init() {
        this.jsonInit({message0,args0,category:B.Categories.operators,style:'operators_blocks',
          inputsInline:true,extensions:['output_'+output]});
      }};
      forms.set(key==='round468'?'go_operator_round':type,{type,args});
    }
    // Reuse the legacy operators for the choices the existing editor understands.
    // A preview must never silently turn into another operation on a real robot.
    const aliases = {
      math: ['MATH',{'+':'add','-':'subtract','*':'multiply','/':'divide'}],
      comparison: ['COMPARISON',{'==':'equal_to','<':'less_than','>':'greater_than'}],
      and_or: ['CHECK',{and:'and',or:'or'}]
    };
    for (const {type} of forms.values()) {
      const alias = aliases[type.slice('go_operator_'.length)];
      B.JavaScript[type] = function (block) {
        const suffix = alias && alias[1][block.getFieldValue(alias[0])];
        if (suffix) return B.JavaScript['go_operator_'+suffix](block);
        if (type==='go_operator_round468') {
          const decimal = block.getInputTargetBlock('DECIMAL');
          if (decimal?.isShadow() && String(decimal.getFieldValue('NUM'))==='0') return B.JavaScript.go_operator_round(block);
        }
        throw Error('Khối GO 4.68 này chỉ hỗ trợ soạn bài. Hãy chọn câu lệnh cũ để chạy.');
      };
    }
    function operatorEntry(doc,{type,args}) {
      const block = doc.createElement('block');
      block.id = type;
      block.setAttribute('type',type);
      for (const arg of args) {
        if (!arg.shadow) continue;
        const input = doc.createElement('value');
        input.setAttribute('name',arg.name);
        const shadow = doc.createElement('shadow');
        shadow.setAttribute('type',arg.shadow);
        const field = doc.createElement('field');
        field.setAttribute('name',arg.shadow==='text'?'TEXT':'NUM');
        field.textContent=String(arg.value);
        shadow.appendChild(field);
        input.appendChild(shadow);
        block.appendChild(input);
      }
      return block;
    }
    B.Blocks.goToolbox = function (...args) {
      const xml = classic.apply(this,args);
      if (!modern()) return xml;
      const doc = new DOMParser().parseFromString(xml,'text/xml');
      const root = doc.documentElement;
      if (root.tagName !== 'xml') return xml;
      const categories = new Map([...root.children].map(c=>[c.id,c]));
      const blocks = new Map([...root.querySelectorAll('category > block')].map(b=>[b.getAttribute('type'),b]));
      const drive = categories.has('drivetrain');
      const order = drive ? ['drivetrain','inertial','motion','magnet','leds'] : ['motion','magnet','leds','inertial'];
      order.push('eye','console','control','timer','events','operators','data','more','comments');
      const label = text => {
        const node = doc.createElement('label');
        node.setAttribute('text',text);
        node.setAttribute('web-class','subcategoryLabel');
        return node;
      };
      root.replaceChildren();
      for (const id of order) {
        const original = categories.get(id);
        if (original) {
          original.removeAttribute('categoryStyle');
          original.setAttribute('colour',colors[id][0]);
          original.setAttribute('secondaryColour',colors[id][2]);
        }
        if (id === 'data' || id === 'more') {
          if (original) root.appendChild(original);
          continue;
        }
        const category = original?.cloneNode(false) || doc.createElement('category');
        if (!original) {
          category.id = id;
          category.setAttribute('name',titles[id]);
          const [primary,,secondary] = colors[id];
          category.setAttribute('colour',primary);
          category.setAttribute('secondaryColour',secondary);
        }
        const ids = drive && id === 'inertial' ? palette.inertialDrive : palette[id];
        let section;
        for (const type of ids) {
          let entry = forms.has(type) ? operatorEntry(doc,forms.get(type)) : blocks.get(type);
          if (!entry && type.startsWith('go_events_') && B.Blocks[type]?.init) {
            entry = doc.createElement('block');
            entry.id = type;
            entry.setAttribute('type',type);
            if (type === 'go_events_when_timer') entry.innerHTML = '<value name="AMOUNT"><shadow type="math_positive_number_only"><field name="NUM">1</field></shadow></value>';
          }
          if (!entry) continue;
          if (gaps.has(type)) category.appendChild(spacer(doc,48));
          if (type==='go_motion_spin_for' || type==='go_motion_spin_to_position') {
            entry.querySelector('field[name="UNITS"]')?.remove();
          }
          if (id === 'drivetrain' || id === 'motion') {
            const next = type.startsWith('go_sensing_') ? 'Values' : type.includes('_set_') ? 'Settings' : 'Actions';
            if (!section) category.appendChild(spacer(doc,-10));
            if (next !== section) category.appendChild(label(category.getAttribute('name')+' - '+next));
            section = next;
          }
          category.appendChild(entry);
        }
        if (category.childElementCount) root.appendChild(category);
      }
      return new XMLSerializer().serializeToString(doc);
    };
    // Keep the native variable and procedure callbacks on their own rows.
    let expanded = true;
    function syncLogic() {
      const tree = document.querySelector('.blocklyToolboxContents');
      if (!tree) return;
      const old = tree.querySelector('.go-logic-toggle');
      if (!modern()) { old?.remove(); return; }
      const rows = tree.querySelectorAll('.blocklyToolboxCategory');
      const control = rows[rows.length - 7];
      if (!control || old?.nextElementSibling === control) return;
      old?.remove();
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'go-logic-toggle';
      const paint = () => {
        toggle.setAttribute('aria-expanded',String(expanded));
        toggle.textContent = expanded ? 'Logic ▴' : 'Logic ▾';
      };
      toggle.onclick = () => {
        expanded = !expanded;
        paint();
        if (expanded) control.querySelector('.blocklyTreeRow')?.click();
      };
      paint();
      tree.insertBefore(toggle,control);
    }
    const treeObserver = new MutationObserver(syncLogic);
    function watchTree() {
      const toolbox = document.querySelector('.blocklyToolboxDiv');
      if (!toolbox) return;
      treeObserver.disconnect();
      treeObserver.observe(toolbox,{childList:true,subtree:true});
      syncLogic();
    }
    const mounted = new MutationObserver(() => {
      if (document.querySelector('.blocklyToolboxContents')) {
        mounted.disconnect();
        watchTree();
      }
    });
    mounted.observe(document.documentElement,{childList:true,subtree:true});
    watchTree();
    let previous = false;
    function refreshCategories() {
      if (previous === modern()) return;
      previous = modern();
      dropdown.hideWithoutAnimation();
      if (workspace()) {
        if (previous) workspace().getAllBlocks(false).forEach(colorBlock);
        controllers.getCurrentMainController().setToolbox(B.Blocks.goToolbox());
      }
      watchTree();
    }
    new MutationObserver(refreshCategories).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
    refreshCategories();
  }

  // Small zoom levels can leave a tablet tap on the block path beside the field.
  // Give Blockly first chance, then open its own field editor on a near miss.
  let tap;
  document.addEventListener('pointerdown',event=>{
    tap=null;
    if(event.pointerType!=='touch'||!event.isPrimary||event.button!==0)return;
    const root=event.target.closest?.('.blocklyDraggable');
    const ws=workspace();
    if(!root||!ws?.getCanvas()?.contains(root)||root.closest('.blocklyFlyout'))return;
    const block=ws.getBlockById(root.getAttribute('data-id'));
    if(!block||!block.isEditable())return;
    let distance=9;
    for(const input of block.inputList)for(const field of input.fieldRow){
      if(typeof field.getOptions!=='function'||typeof field.showEditor!=='function')continue;
      const node=field.getSvgRoot?.();
      if(!node)continue;
      const r=node.getBoundingClientRect();
      if(!r.width||!r.height)continue;
      const dx=Math.max(r.left-event.clientX,event.clientX-r.right,0);
      const dy=Math.max(r.top-event.clientY,event.clientY-r.bottom,0);
      const gap=Math.hypot(dx,dy);
      if(gap<distance){
        distance=gap;tap={field,node,ws,id:event.pointerId,x:event.clientX,y:event.clientY};
      }
    }
  },true);
  document.addEventListener('pointermove',e=>{
    if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>6)tap=null;
  },true);
  document.addEventListener('pointercancel',()=>tap=null,true);
  document.addEventListener('pointerup',event=>{
    const hit=tap;tap=null;
    if(!hit||event.pointerId!==hit.id)return;
    setTimeout(()=>{
      if(!hit.node.isConnected||document.hidden||hit.ws.isDragging?.()||
         B.DropDownDiv?.isVisible?.()||B.WidgetDiv?.isVisible?.()||
         document.querySelector('.blocklyDragging,.blocklyHtmlInput'))return;
      hit.field.showEditor();
    },100);
  },true);
  const connected = () => !!window.VexTraining || (!!hw && hw.getConnectionState() === hardware.BrainConnectionState.Connected);
  const post = data => window.parent.postMessage(data, location.origin);
  if (typeof window.createRobotMovement === 'function') {
  const movement = window.createRobotMovement();
  const movementEvents = requireModule('./src/GlobalEventSystem.ts');
  movementEvents.on('HWInterface.GOStatusUpdate', (_sensors, status) => {
    if (!connected()) return;
    const constructor = config.getJSConstructorList().join('\n').match(/new Drivetrain\(\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)/);
    const drive = constructor && Number(constructor[3]) > 0
      ? { left: Number(constructor[1]), right: Number(constructor[2]), ratio: Number(constructor[3]) } : null;
    movement.sample(status?.ports, drive, Date.now());
  });
  setInterval(() => post(movement.state(connected(), Date.now())), 250);
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || (event.source !== window.parent && event.source !== window) || event.data?.type !== 'vex-movement-reset') return;
    movement.reset();
    post(movement.state(connected(), Date.now()));
  });
  }
  // Use the full vendor project format, including the robot configuration.
  (function setupAutosave(){
    const manager=requireModule('./src/FileSys/ProjectManager.ts');
    const project=manager.currentProject;
    if(!project){setTimeout(setupAutosave,100);return;}
    if(new URLSearchParams(location.search).has('brainBay')&&!window.VexTraining){
      document.documentElement.classList.add('brain-bay');
      const go=requireModule('./src/HardwareInterface/controllers/VEXGOController.ts').goController;
      const ports=createPortMonitor(connected,()=>performance.now());
      requireModule('./src/GlobalEventSystem.ts').on('HWInterface.GOStatusUpdate',ports.update);
      let powerBusy=false;
      window.brainBay=Object.freeze({
        ...(window.__bayRadio&&/^\d+$/.test(new URLSearchParams(location.search).get('brainBay'))?{
          async power(mode){
            if(powerBusy||!window.__bayRadio.linked()||!connected()||interpreter.isRunning||pending||
              controllerDeviceActive||Date.now()<stopUntil||mode!=='off')throw Error('Chưa sẵn sàng');
            const ble=requireModule('./node_modules/@rm-vca/vex-ble-device-manager/dist_lib/src/index.js');
            powerBusy=true;ports.reset();
            try{
              await ble.powerOff();
            }finally{powerBusy=false}
          }
        }:{}),
        compileShared:()=>{
          if(!/^coach\d+$/.test(new URLSearchParams(location.search).get('brainBay')))throw Error('Sai phòng học');
          const code=codeGen.runGOCode(false);
          if(!code)throw Error('Kiểm tra lại các khối lệnh');
          return {code,names:controllers.javascriptVariableNames()};
        },
        runShared:async(editor,valid=()=>true,claim)=>{
          if(!/^\d+$/.test(new URLSearchParams(location.search).get('brainBay'))||!connected()||
             interpreter.isRunning||controllerDeviceActive||pending||Date.now()<stopUntil)throw Error('Brain chưa sẵn sàng');
          const generation=stopGeneration, snapshot=editor.draft();
          const data=JSON.parse(snapshot);
          if(data.platform!=='GO'||!Array.isArray(data.rconfig))throw Error('Cấu hình GO không hợp lệ');
          if(/type="go_drivetrain_/.test(data.workspace)&&!data.rconfig.length)
            throw Error('Chọn hệ truyền động trong Thiết bị trước khi chạy');
          const compiled=editor.compileShared();
          const controller=go._configController;
          const check=()=>{
            if(generation!==stopGeneration||!connected()||document.hidden||powerBusy||
               !valid()||editor.draft()!==snapshot)throw Error('Đã hủy chạy · Kiểm tra kết nối và bài');
          };
          check();
          pending=true;
          try{
            const devices=()=>JSON.stringify(config.getRCSaveData());
            const expected=JSON.stringify(data.rconfig);
            if(devices()!==expected){
              // VEX's configuration change listener forwards the new ports to the linked Brain.
              config.loadDevices(data.rconfig);
              await new Promise(resolve=>setTimeout(resolve,350));
            }
            await controller.resolveWhenSafeToSendCommands();
            check();
            if(devices()!==expected)throw Error('Cấu hình cổng chưa khớp');
            // Verify the learner has not cancelled while the ports were being configured.
            if(claim&&!(await claim()))throw Error('Lượt chạy đã hủy hoặc hết hạn');
            check();
            interpreter.setProgram(compiled.code);
            interpreter.setVarNames(compiled.names);
            interpreter.run();
          }finally{pending=false}
        },
        canvas:()=>workspace()?.getCanvas(),
        dock(action){
          const ws=workspace();
          if(!ws||document.body.inert)return;
          if(action==='center')ws.scrollCenter();
          else if(action==='in'||action==='out')ws.zoomCenter(action==='in'?1:-1);
          else if(action==='undo'||action==='redo')ws.undo(action==='redo');
        },
        draft:()=>{
          const data=JSON.parse(project.getFileContentString());
          data.workspace=new XMLSerializer().serializeToString(B.Xml.workspaceToDom(workspace()));
          return JSON.stringify(data);
        },
        ensureVirtualDevices:()=>{
          try{
            if(workspace()&&config.getRCSaveData().length===0){
              const device=new config.DeviceObject('Drivetrain',undefined,true);
              device.portUpdate([1,4]);
              device.addBufferedDevice();
              return true;
            }
          }catch{}
          return false;
        },
        applyDraft:async content=>{
          if(interpreter.isRunning||pending||controllerDeviceActive)throw Error('Hãy dừng trước khi cập nhật');
          const data=JSON.parse(content);
          const xml=new DOMParser().parseFromString(data.workspace,'application/xml').documentElement;
          if(xml.localName!=='xml'||xml.querySelector('parsererror,script,foreignObject,iframe')||
             [...xml.querySelectorAll('block,shadow')].some(el=>!Object.hasOwn(B.Blocks,el.getAttribute('type'))))
            throw Error('Khối lệnh không tương thích');
          const prev=JSON.parse(project.getFileContentString());
          if(JSON.stringify(prev.rconfig)!==JSON.stringify(data.rconfig)){
            await project.loadProjectData(JSON.stringify({...prev,...data}),null);
            await new Promise(resolve=>setTimeout(resolve,350));
          }
          const ws=workspace();
          const original=B.Xml.workspaceToDom(ws);
          B.Events.disable();
          try{
            ws.clear();
            B.Xml.domToWorkspace(xml,ws);
            ws.clearUndo();
          }catch(err){
            ws.clear();B.Xml.domToWorkspace(original,ws);throw err;
          }finally{B.Events.enable()}
          project.saveWorkspaceToStorage();
        },
        radio:()=>({
          assigned:!!window.__bayRadio?.assigned(),
          idle:!!hw&&hw.getConnectionState()===hardware.BrainConnectionState.Disconnected&&!window.__bayRadio?.linked()
        }),
        connect:async retry=>{
          const radio=window.__bayRadio;
          if(!radio||!hw||connected())throw Error('Chưa sẵn sàng');
          ports.reset();
          if(retry)return radio.resume(()=>hw.openConnection());
          return hw.openConnection();
        },
        disconnect:async()=>{
          if(!window.__bayRadio||!hw)return;
          ports.reset();
          await hw.closeConnection();
        },
        ports:ports.read,
        diagnostics:ports.diagnostics,
        readConfig:async()=>{
          if(!connected()||interpreter.isRunning||pending||controllerDeviceActive)return null;
          return window.__bayRadio?.readConfig();
        },
        eye:()=>ports.eye(go?.sensorValues?.eye),
        project:()=>project.getFileContentString(),
        review:async content=>{
          if(interpreter.isRunning||pending||controllerDeviceActive||Date.now()<stopUntil)throw Error('Dừng chương trình trước khi mở bài');
          const data=JSON.parse(content);
          if(data.platform!=='GO'||typeof data.workspace!=='string')throw Error('Bài không phù hợp');
          await project.loadProjectData(JSON.stringify({...JSON.parse(project.getFileContentString()),...data}),null);
        },
        connected:()=>!!hw&&hw.getConnectionState()===hardware.BrainConnectionState.Connected,
        running:()=>!!interpreter.isRunning||pending,
        stop:()=>stop()
      });
    }
    const bindingKey='mindx-go-controller-v1';
    const sanitizeBindings=value=>Array.isArray(value)?value.filter(b=>b&&typeof b.id==='string'&&typeof b.key==='string'&&typeof b.signature==='string'&&typeof b.label==='string'&&Array.isArray(b.args)).slice(0,24).map(b=>({id:b.id.slice(0,100),key:b.key.slice(0,40),signature:b.signature.slice(0,1000),label:b.label.slice(0,36),args:b.args.slice(0,100).map(a=>typeof a==='boolean'?a:String(a??'').slice(0,10000))})):[];
    let projectBindings=[];
    try{projectBindings=sanitizeBindings(JSON.parse(localStorage.getItem(bindingKey)||'[]'));}catch{}
    window.addEventListener('vex-bindings-changed',event=>{projectBindings=sanitizeBindings(event.detail);});
    const restoreBindings=value=>{
      projectBindings=sanitizeBindings(value);
      try{localStorage.setItem(bindingKey,JSON.stringify(projectBindings));}catch{}
      post({type:'vex-project-bindings',bindings:projectBindings});
    };
    const attachBindings=()=>{
      const data=project.projectData;
      if(!data||data.__studioBindingsAttached)return;
      const serialize=data.getFileContentString.bind(data);
      data.getFileContentString=()=>{
        const result=JSON.parse(serialize());
        result.mindxController={version:1,bindings:projectBindings};
        return JSON.stringify(result);
      };
      data.__studioBindingsAttached=true;
    };
    const loadProject=project.loadProjectData.bind(project);
    project.loadProjectData=async function(content,...args){
      const previous=project.projectData;
      const metadata=JSON.parse(content).mindxController;
      const result=await loadProject(content,...args);
      if(project.projectData!==previous){
        restoreBindings(metadata?.version===1?metadata.bindings:[]);
        attachBindings();
      }
      return result;
    };
    attachBindings();
    manager.projectLoadEvent.registerCallback(attachBindings);
    // Startup restoration can finish before this bridge is installed.
    try{
      const saved=JSON.parse(localStorage.getItem('projectDataGO')||'null');
      if(saved?.mindxController?.version===1)restoreBindings(saved.mindxController.bindings);
    }catch{}
    const save=project.saveWorkspaceToStorage.bind(project);
    let loaded=!!workspace()&&!!project.projectData,lastSaved='',status='Waiting for editor',savedAt=null;
    const report=()=>document.dispatchEvent(new CustomEvent('vex-autosave-state',{detail:{enabled:window.__vexAutoSaveEnabled!==false,status,savedAt}}));
    manager.projectLoadEvent.registerCallback(()=>{loaded=true;});
    project.saveWorkspaceToStorage=function(){
      if(window.__vexAutoSaveEnabled===false||!loaded||!workspace()||!project.projectData)return;
      try{
        const content=project.getFileContentString();
        if(!content)return;
        const fingerprint=project.getProjectName()+'\n'+content;
        if(fingerprint===lastSaved)return;
        save();
        lastSaved=fingerprint;savedAt=Date.now();status='Saved';report();
      }catch{status='Could not save — use File to download a copy';report();}
    };
    window.addEventListener('message',event=>{
      if(event.origin!==location.origin||(event.source!==window.parent&&event.source!==window)||event.data?.type!=='vex-autosave-toggle')return;
      window.__vexAutoSaveEnabled=event.data.enabled===true;
      try{
        localStorage.setItem('mindx-go-autosave',window.__vexAutoSaveEnabled?'on':'off');
        status=window.__vexAutoSaveEnabled?'Waiting to save':'Off';
        if(window.__vexAutoSaveEnabled){lastSaved='';project.saveWorkspaceToStorage();}
      }catch{status='Could not save preference — browser storage unavailable';}
      report();
    });
    setInterval(()=>{
      project.saveWorkspaceToStorage();
      if(window.__vexAutoSaveEnabled===false)status='Off';
      report();
    },2000);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)project.saveWorkspaceToStorage();});
    window.addEventListener('pagehide',()=>project.saveWorkspaceToStorage());
  })();
  let controllerRun = false, controllerDeviceActive = false, completingCall = false;
  const originalRunComplete = interpreter.onRunComplete;
  interpreter.onRunComplete = function (...args) {
    originalRunComplete.apply(this,args);
    // The vendor keeps normal projects alive for events after their main stack
    // ends. A standalone controller call must release that running state.
    if(controllerRun && this.isRunning){
      controllerRun=false;
      completingCall=true;
      try { this.stop(true); }
      finally { completingCall=false; }
    }
  };
  let highlighted = [], highlightTimer = null, highlightStarted = 0;
  function clearFunctionHighlight() {
    clearTimeout(highlightTimer);
    highlighted.forEach(root=>root.classList.remove('studio-function-running'));
    highlighted = [];
  }
  function highlightFunction(signature) {
    clearFunctionHighlight();
    const definition=workspace()?.getAllBlocks(false).find(block=>block.type==='procedures_definition'&&block.getInputTargetBlock('custom_block')?.mutationToDom().getAttribute('proccode')===signature);
    if(!definition)return;
    highlighted=[definition,definition.getInputTargetBlock('custom_block')].map(block=>block?.getSvgRoot?.()).filter(Boolean);
    highlighted.forEach(root=>root.classList.add('studio-function-running'));
    highlightStarted=Date.now();
  }
  function functions() {
    const ws = workspace();
    if (!ws) return [];
    return ws.getAllBlocks(false).filter(block => block.type === 'procedures_definition').map(block => {
      const prototype = block.getInputTargetBlock('custom_block');
      const mutation = prototype?.mutationToDom();
      if (!mutation) return null;
      const signature = mutation.getAttribute('proccode');
      const names = JSON.parse(mutation.getAttribute('argumentnames') || '[]');
      const defaults = JSON.parse(mutation.getAttribute('argumentdefaults') || '[]');
      const types = signature.match(/%[snb]/g) || [];
      return { signature, args: names.map((name,index) => ({name, type:types[index] === '%b' ? 'boolean' : types[index] === '%n' ? 'number' : 'text', value:defaults[index] ?? ''})) };
    }).filter(Boolean);
  }
  function compileFunction(signature, values = []) {
    window.VexTraining?.prepare();
    const ws = workspace();
    if (!ws) throw new Error('The editor is still loading.');
    const selected = ws.getAllBlocks(false).find(block => block.type === 'procedures_definition' && block.getInputTargetBlock('custom_block')?.mutationToDom().getAttribute('proccode') === signature);
    if (!selected) throw new Error('This My Block no longer exists. Choose another function.');
    const mutation = selected.getInputTargetBlock('custom_block').mutationToDom();
    const names = JSON.parse(mutation.getAttribute('argumentnames') || '[]');
    const ids = JSON.parse(mutation.getAttribute('argumentids') || '[]');
    const types = signature.match(/%[snb]/g) || [];
    const required=new Set();
    function includeDefinition(definition){
      if(required.has(definition.id))return;
      required.add(definition.id);
      definition.getDescendants(false).filter(block=>block.type==='procedures_call').forEach(call=>{
        const calledSignature=call.mutationToDom().getAttribute('proccode');
        const dependency=ws.getAllBlocks(false).find(block=>block.type==='procedures_definition'&&block.getInputTargetBlock('custom_block')?.mutationToDom().getAttribute('proccode')===calledSignature);
        if(!dependency)throw new Error('My Block not found: '+calledSignature);
        includeDefinition(dependency);
      });
    }
    includeDefinition(selected);
    const original = B.Xml.workspaceToDom(ws);
    const xml = original.cloneNode(true);
    // Only required definitions and variables are copied. Unrelated My Blocks
    // may have incomplete device settings and must not break this call.
    // Existing when-started stacks
    // and disconnected blocks are never executed or changed by a control.
    [...xml.children].forEach(node => { if(node.tagName.toLowerCase() !== 'variables' && !required.has(node.getAttribute('id'))) node.remove(); });
    const element = name => xml.ownerDocument.createElement(name);
    const start = element('block');start.setAttribute('type','go_events_when_started');
    const next = element('next'), call = element('block');call.setAttribute('type','procedures_call');
    call.appendChild(mutation.cloneNode(true));
    names.forEach((name,index) => {
      const input = element('value');input.setAttribute('name',ids[index]);
      const shadow = element('shadow'), field = element('field');
      const value = values[index] ?? functions().find(f=>f.signature===signature)?.args[index]?.value ?? '';
      if(types[index] === '%b') {
        shadow.setAttribute('type','logic_boolean');field.setAttribute('name','BOOL');field.textContent = value === true || value === 'true' ? 'TRUE' : 'FALSE';
      } else if(types[index] === '%n') {
        if(!Number.isFinite(Number(value)))throw new Error('Enter a valid number for '+name+'.');
        shadow.setAttribute('type','math_number');field.setAttribute('name','NUM');field.textContent = String(Number(value));
      } else { shadow.setAttribute('type','text');field.setAttribute('name','TEXT');field.textContent = String(value); }
      shadow.appendChild(field);input.appendChild(shadow);call.appendChild(input);
    });
    next.appendChild(call);start.appendChild(next);xml.appendChild(start);
    const clone = new B.Workspace();
    const prefix = B.JavaScript.STATEMENT_PREFIX;
    const textGenerator = B.JavaScript.text;
    B.Events.disable();
    try {
      B.Xml.domToWorkspace(xml,clone);
      window.VexTraining?.validate(clone);
      B.JavaScript.STATEMENT_PREFIX = null;
      // The APK generator changes quote delimiters without escaping double
      // quotes. Serialize text safely, including control arguments and bodies.
      B.JavaScript.text = block => [JSON.stringify(block.getFieldValue('TEXT')), B.JavaScript.ORDER_ATOMIC];
      // Headless blocks lack the rendered hat shape. The vendor's scrub_
      // otherwise appends the next stack AGAIN after the function definition.
      clone.getTopBlocks(false).filter(block=>block.type==='procedures_definition'||block.type==='go_events_when_started').forEach(block=>{block.isHatBlock=()=>true;});
      // Headless blocks have no rendered hat shape, so the vendor's
      // workspaceToCode would skip their entry point. Generate it explicitly.
      B.JavaScript.init(clone);
      window.VexTraining?.initializeVariables(clone);
      clone.getTopBlocks(true).filter(block=>block.type==='procedures_definition').forEach(block=>B.JavaScript.blockToCode(block));
      const entry=clone.getTopBlocks(false).find(block=>block.type==='go_events_when_started');
      B.JavaScript.blockToCode(entry);
      const generated = B.JavaScript.finish('');
      if(window.VexTraining)return generated;
      return codeGen.genGOClasses() + '\nvar console_precision = 0;\n' + codeGen.genGOConstructors() + config.getDeviceDefaults() + generated;
    } finally { clone.dispose(); B.JavaScript.STATEMENT_PREFIX = prefix; B.JavaScript.text = textGenerator; B.Events.enable(); }
  }
  async function runFunction(signature,args) {
    if(!enabled)throw new Error('Enable controls first.');
    if(window.VexTraining)return window.VexTraining.runFunction(signature,args);
    if(!connected())throw new Error('Connect a VEX GO Brain before running a function.');
    if(pending || interpreter.isRunning || Date.now() < stopUntil)throw new Error('A function is running or stopping. Wait, or press Stop.');
    pending = true;
    let phase='Compilation';
    try {
      const code = compileFunction(signature,args);
      phase='Starting function';
      interpreter.setProgram(code);
      interpreter.setVarNames(controllers.javascriptVariableNames());
      highlightFunction(signature);
      controllerRun=true;
      controllerDeviceActive=true;
      interpreter.run();
      return {signature};
    } catch(error) { controllerRun=false;clearFunctionHighlight(); throw new Error(phase+' failed: '+(error?.message||String(error))); }
    finally { pending = false; }
  }
  function stop() {
    stopGeneration++;
    if(window.VexTraining){window.VexTraining.stop();return {stopped:true};}
    stopUntil = Date.now()+500;
    if(interpreter.isRunning||controllerDeviceActive) interpreter.stop();
    clearFunctionHighlight();
    return {stopped:true};
  }
  interpreter.on('onRunning',()=>{last='';post({type:'vex-controller-state',functions:functions(),connected:connected(),running:true});});
  interpreter.on('onStop',()=>{
    last='';
    post({type:'vex-controller-state',functions:functions(),connected:connected(),running:true});
    controllerRun=false;
    if(!completingCall)controllerDeviceActive=false;
    stopUntil=Date.now()+(completingCall?0:500);
    // Keep very short calls visible, while long calls stay outlined until done.
    clearTimeout(highlightTimer);
    highlightTimer=setTimeout(clearFunctionHighlight,Math.max(0,600-(Date.now()-highlightStarted)));
  });
  window.VexStudio = Object.freeze({functions,compileFunction,runFunction,stop,snapshot:()=>({functions:functions(),connected:connected(),running:!!window.VexTraining?.running||interpreter.isRunning||pending||Date.now()<stopUntil})});
  window.addEventListener('message',async event => {
    if(event.origin !== location.origin || event.source !== window.parent || event.data?.type !== 'vex-controller')return;
    const {id,action,signature,args} = event.data;
    try {
      let result;
      if(action === 'enable') { enabled = event.data.enabled === true; if(!enabled)stop(); result={enabled}; }
      else if(action === 'keys') { assignedKeys = new Set(Array.isArray(event.data.keys)?event.data.keys.filter(k=>typeof k==='string'):[]); result={}; }
      else if(action === 'run')result=await runFunction(signature,args);
      else if(action === 'check'){
        if(interpreter.isRunning)throw new Error('Wait for the running function to finish before checking code.');
        try{
          const code=compileFunction(signature,args);
          requireModule('./node_modules/@rm-vca/js-interpreter/dist/index.js').acorn.parse(code);
          result={checked:signature};
        }catch(error){throw new Error('Compilation failed: '+(error?.message||String(error)));}
      }
      else if(action === 'stop')result=stop();
      else if(action === 'snapshot')result=window.VexStudio.snapshot();
      else throw new Error('Unknown controller action.');
      post({type:'vex-controller-result',id,ok:true,result});
    }catch(error){post({type:'vex-controller-result',id,ok:false,error:error.message});}
  });
  document.addEventListener('keydown',event=>{
    if(event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.('input,textarea,select,[contenteditable="true"]'))return;
    if(event.code !== 'Escape' && !assignedKeys.has(event.code))return;
    event.preventDefault();
    if(event.code === 'Escape' && enabled)stop();
    post({type:'vex-controller-key',code:event.code,down:true});
  });
  document.addEventListener('keyup',event=>post({type:'vex-controller-key',code:event.code,down:false}));
  document.addEventListener('visibilitychange',()=>{if(document.hidden && enabled)stop();});
  window.addEventListener('pagehide',()=>{if(enabled)stop();});
  window.addEventListener('blur',()=>{post({type:'vex-controller-release'});setTimeout(()=>{if(enabled && !document.hasFocus())stop();},0);});
  const isBrainBay = new URLSearchParams(location.search).has('brainBay');
  let last = '', mobileInitialized = false;
  if(isBrainBay){
    let tabletZoomApplied = false;
    const syncBayMobile = ()=>{
      const ws = workspace();
      if(!ws)return;
      if(!tabletZoomApplied){
        tabletZoomApplied = true;
        try{
          if(window.matchMedia?.('(pointer: coarse)')?.matches && innerWidth >= 720 && innerHeight >= 520 && typeof ws.setScale === 'function' && (ws.scale || 0.675) < 0.82){
            ws.setScale(0.84);
            B.svgResize(ws);
          }
        }catch{}
      }
      const mobile = innerWidth <= 700;
      if(mobile !== mobileInitialized){controllers.getCurrentMainController().setAutoCollapse(mobile);mobileInitialized=mobile;}
    };
    window.addEventListener('resize',syncBayMobile);
    setInterval(syncBayMobile,2000);
  }else{
    setInterval(()=>{
      if(!workspace())return;
      if(!connected()&&highlighted.length)clearFunctionHighlight();
      const mobile = innerWidth <= 700;
      if(mobile !== mobileInitialized){controllers.getCurrentMainController().setAutoCollapse(mobile);mobileInitialized=mobile;}
      const state={type:'vex-controller-state',functions:functions(),connected:connected(),running:!!window.VexTraining?.running||interpreter.isRunning||pending||Date.now()<stopUntil};
      const serialized=JSON.stringify(state);if(serialized!==last){post(state);last=serialized;}
    },500);
  }
})();
