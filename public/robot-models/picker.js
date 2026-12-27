(() => {
  const key = 'mindx.robocode.body';
  const classic = 'go-super-code-base-2-0';
  const live = new Set();
  let localParts;
  let selected = classic, menu, catalog, request = 0;
  try {
    selected = localStorage.getItem(key) || (localStorage.getItem('robocode.robotBody') === 'rover' ? 'rover' : classic);
  } catch {}
  if (!/^(go-(super-)?code-base-2-0(-[a-z]+)*|go-competition-(base(-2-0)?(-claw)?|advanced(-2-0)?)|go-code-base(-led-bumper-top|-eye-(down|forward|electromagnet))?|go-super-code-base|go-shuttle|mindx-vr|rover|vex-go-super-code-base)$/.test(selected)) selected = classic;

  if(['mindx-vr','rover'].includes(selected))selected=classic;
  window.mxFieldBody=({id,model}={})=>{
    if(model==='iq-delivery')return model;
    if(!id||id==='sandbox'||id==='football-08')return selected;
    if(['single-motor-lesson-1','motor-eye-bumper'].includes(id))return 'go-shuttle-sensors';
    if(['two-motor-magnet-lesson-3a','forest-maze'].includes(id))return 'go-eye-led';
    if(id==='line-capsule')return 'go-code-base-2-0-eye-down';
    if(id.startsWith('training-sensor-eye'))return 'go-code-base-2-0-eye-forward';
    if(id.startsWith('training-sensor-bumper')||id==='maze-slalom')return classic+'-front-led-bumper';
    if(id==='two-motor-led-lesson-4')return 'go-code-base-2-0-led-bumper-top';
    if(id.startsWith('training-cargo')||id==='metal-retrieval'||id==='two-motor-magnet-lesson-3')return classic;
    return model?.startsWith('go-')?model:'go-code-base-2-0';
  };

  function release(scene) {
    scene?.removeFromParent();
    scene?.traverse(node => {
      node.geometry?.dispose();
      if (node.material) for (const material of [node.material].flat()) material.dispose();
    });
  }

  // Split the CAD into narrow columns so the open space between forks
  // stays traversable. Build once on load, in robot-local simulator units.
  function collisionShape(body, Box, Vector) {
    body.updateMatrixWorld(true);
    const bounds=new Box().setFromObject(body,true);
    const cell=Math.max(.015,bounds.getSize(new Vector()).x/8);
    const bins=new Map(), v=new Vector();
    body.traverse(mesh=>{
      const attr=mesh.geometry?.attributes?.position;
      if(!attr)return;
      for(let i=0;i<attr.count;i++){
        v.fromBufferAttribute(attr,i).applyMatrix4(mesh.matrixWorld);
        const key=Math.floor(v.x/cell)+','+Math.floor(v.z/cell);
        if(!bins.has(key))bins.set(key,new Box());
        bins.get(key).expandByPoint(v);
      }
    });
    return Array.from(bins.values(),box=>{
      box.min.y=Math.max(.002,box.min.y);
      return {center:box.getCenter(new Vector()),size:box.getSize(new Vector()).toArray().map(n=>Math.max(.005,n)),yaw:0,pitch:0,roll:0};
    });
  }

  function wheelMotion(body, wheels, Box, Vector) {
    const axis=new Vector(1,0,0).applyQuaternion(body.quaternion.clone().invert());
    const rollers=wheels.map(node=>{
      const box=new Box().setFromObject(node,true);
      const center=box.getCenter(new Vector());
      const passive=node.name==='part-wheel-front'||node.name==='part-wheel-rear2'&&wheels.length===3;
      return {node,x:passive?0:center.x,radius:(box.max.y-box.min.y)/2};
    });
    const axleGear=body.getObjectByName('part-drive-gear');
    const motorGear=body.getObjectByName('part-motor-gear');
    const driver=rollers.find(w=>w.node.name==='part-wheel-L');
    let last;
    return pose=>{
      const {x,z,heading}=pose, previous=last;
      last={x,z,heading};
      if(!previous)return;
      const dx=x-previous.x,dz=z-previous.z,angle=heading-previous.heading;
      const yaw=Math.atan2(Math.sin(angle),Math.cos(angle));
      if(Math.hypot(dx,dz)>.75||Math.abs(yaw)>1.5)return;
      const mid=previous.heading+yaw/2;
      const distance=dx*Math.sin(mid)+dz*Math.cos(mid);
      for(const wheel of rollers){
        const spin=axleGear&&driver?distance/driver.radius:(distance-yaw*wheel.x)/wheel.radius;
        if(wheel===driver&&axleGear&&motorGear){
          axleGear.rotateOnWorldAxis(axis,spin);
          motorGear.rotateOnWorldAxis(axis,-spin);
        }
        if(Number.isFinite(spin))wheel.node.rotateOnWorldAxis(axis,spin);
      }
    };
  }

  // Centre of the lower magnet face, in baked model metres.
  const magnetPosts={
    'mindx-vr':[0,.009,-.064],
    'go-code-base-eye-electromagnet':[0,.027525,-.0508],
    'go-super-code-base':[0,.027525,-.0508],
    'go-code-base-2-0-eye-electromagnet':[.00302506,.027525,-.0762],
    'go-super-code-base-2-0':[.00302506,.027525,-.0762],
    'go-super-code-base-2-0-front-led-bumper':[.00302506,.027525,-.0762],
    'go-super-code-base-2-0-pen-holder':[.00302506,.027525,-.0762],
    'vex-go-super-code-base':[-.00007494,.05292494,-.0762]
  };
  window.mxCadMagnet=()=>!!magnetPosts[selected];
  window.bindGoMagnet=(robot,magnets,height)=>{
    for(const magnet of magnets){
      magnet.originalMount??={mount:magnet.mount,radius:magnet.catchRadiusMeters};
      const pole=robot.cadPole,eye=robot.cadOptics?.[0];
      magnet.cadMissing=!!robot.cadOptics&&!pole;
      magnet.pole=pole;
      magnet.mount=pole?{x:pole.x,y:pole.y+height/2,z:pole.z}:magnet.originalMount.mount;
      magnet.catchRadiusMeters=pole?Math.hypot(eye.x-pole.x,eye.z-pole.z):magnet.originalMount.radius;
      if(magnet.cadMissing)magnet.release();
    }
  };
  // Practice maps have no rigid-body world. Integrate the vertical drop
  // there only, leaving Rapier to handle gravity on physics maps.
  window.stepGoDiscs=(objects,meshes,magnets,dt,physics)=>{
    if(physics)return;
    objects.forEach((disc,i)=>{
      if(disc.shape!=='disc'||!disc.pushable||disc.material!=='metal')return;
      const pole=magnets.find(m=>m.heldEntityId===disc.id)?.pole;
      if(pole){
        disc.y=Math.min(Math.max(0,pole.y-disc.height), (disc.y??0)+dt*.45);
        disc.fallSpeed=0;
      }else if(disc.y>0){
        disc.fallSpeed=(disc.fallSpeed||0)+9.81*dt;
        disc.y=Math.max(0,disc.y-disc.fallSpeed*dt);
      }
      if(meshes[i])meshes[i].position.y=(disc.y??0)+disc.height/2;
    });
  };
  const eyeFrames = {"go-code-base-2-0-eye-down":[[[0.0030251,0.03125,-0.0508],[0,-1,0]]],"go-code-base-2-0-eye-electromagnet":[[[0.0030251,0.043825,-0.0508],[0,-1,0]]],"go-code-base-2-0-eye-forward":[[[0.0030251,0.05,-0.06955],[0,0,-1]]],"go-code-base-2-0-led-bumper-top":[],"go-code-base-2-0":[],"go-code-base-eye-down":[[[0,0.03125,-0.0254],[0,-1,0]]],"go-code-base-eye-electromagnet":[[[0,0.043825,-0.0254],[0,-1,0]]],"go-code-base-eye-forward":[[[0,0.05,-0.04415],[0,0,-1]]],"go-code-base-led-bumper-top":[],"go-code-base":[],"go-competition-advanced-2-0":[[[0.01505,0.0162574,-0.109118],[0,-1,0]],[[-0.0067547,0.0146763,-0.0691595],[-0.0675818,-0.7071069,-0.7038697]]],"go-competition-advanced":[[[-0.034505,0.0129106,-0.0371094],[-0.6864266,1e-7,-0.7271991]]],"go-competition-base-2-0-claw":[[[-0.0066273,0.0146677,-0.0690879],[-0.0675084,-0.707107,-0.7038767]]],"go-competition-base-2-0":[[[0.0092182,0.0146343,-0.0699765],[-0.0353037,-0.7071067,-0.706225]]],"go-competition-base-claw":[[[-0.0343483,0.0137798,-0.0369342],[-0.6863561,0.017452,-0.7270562]]],"go-competition-base":[[[-0.0344959,0.012686,-0.0371048],[-0.686394,0,-0.7272299]]],"go-shuttle":[],"go-super-code-base-2-0-front-led-bumper":[[[0.0030251,0.043825,-0.0508],[0,-1,0]]],"go-super-code-base-2-0-pen-holder":[[[0.0030251,0.043825,-0.0508],[0,-1,0]]],"go-super-code-base-2-0":[[[0.0030251,0.043825,-0.0508],[0,-1,0]]],"go-super-code-base":[[[0,0.043825,-0.0254],[0,-1,0]]],"vex-go-super-code-base":[[[-0.0000749,0.0692249,-0.0508],[0,-1,0]]]};
  eyeFrames['go-shuttle-sensors']=[[[0,.044475,-.0635],[0,-1,0]]];
  eyeFrames['go-eye-led']=eyeFrames['go-code-base-2-0-eye-forward'];
  eyeFrames['mindx-vr']=[[[0,.018,-.044],[0,-1,0]]];
  function attachEyes(group,body,id,Vector){
    group.showEyeHits?.dispose();
    group.showEyeHits=undefined;
    group.cadOptics=body?[]:undefined;
    if(!body)return;
    const markers=[];
    // Face centres and outward normals measured on the loaded GLB, in metres.
    const mounts=body.userData.iqMounts
    if(mounts){
      group.cadOptics.mounts={}
      for(const [port,[pos,axis]] of Object.entries(mounts)){
        const origin=new Vector(...pos).applyMatrix4(body.matrix)
        const dir=new Vector(...axis).transformDirection(body.matrix)
        group.cadOptics.mounts[port]={x:origin.x,y:origin.y,z:origin.z,yaw:Math.atan2(dir.x,dir.z),pitch:-Math.asin(Math.max(-1,Math.min(1,dir.y))),roll:0}
      }
    }
    for(const [centre,normal] of (mounts?.['eye-front']?[mounts['eye-front']]:eyeFrames[id]||[])){
      const direction=new Vector(...normal).transformDirection(body.matrix);
      const scale=body.scale.x;
      const origin=new Vector(...centre).applyMatrix4(body.matrix);
      group.cadOptics.push({x:origin.x,y:origin.y,z:origin.z,scale,origin,direction,
        yaw:Math.atan2(direction.x,direction.z),pitch:-Math.asin(Math.max(-1,Math.min(1,direction.y))),roll:0});
    }
    group.showEyeHits=(readings,modules,Mesh,Ring,Material)=>{
      let i=0;
      for(const m of modules){
        if(m.kind!=='eye')continue;
        const lens=group.cadOptics[i];
        if(!lens)break;
        if(!markers[i]){
          const radius=.004*lens.scale;
          const dot=new Mesh(new Ring(radius*.55,radius,24),new Material({color:0x00b9ed,side:2,depthWrite:false}));
          dot.name='EyeHit';
          dot.quaternion.setFromUnitVectors(new Vector(0,0,1),lens.direction);
          // Stretch a two-row annulus along local +Z. This envelope is
          // visual only: the sensor still samples a single central ray.
          const shell=new Ring(.45,1,32);
          const pos=shell.attributes.position;
          for(let j=0;j<pos.count;j++){
            pos.setZ(j,Math.hypot(pos.getX(j),pos.getY(j))>.75?1:0);
          }
          pos.needsUpdate=true;
          shell.computeBoundingSphere();
          const glow=opacity=>new Material({color:0x18caff,transparent:true,opacity,side:2,depthWrite:false});
          const beam=new Mesh(shell,glow(.16));
          beam.name='EyeBeam';
          beam.position.copy(lens.origin);
          beam.quaternion.copy(dot.quaternion);
          const cap=new Mesh(new Ring(0,1,32),glow(.21));
          cap.position.z=1;
          beam.add(cap);
          group.add(beam,dot);
          markers.push({dot,beam});
        }
        const {dot,beam}=markers[i++],hit=readings[m.id];
        const limit=hit?.rangeMm??40;
        const mm=Math.max(0,Math.min(hit?.distanceMm??limit,limit));
        const length=mm*lens.scale*.001;
        const width=(3+mm*.14)*lens.scale*.001;
        beam.visible=length>.001;
        beam.scale.set(width,width,Math.max(.0001,length-.0005));
        dot.visible=beam.visible && hit?.distanceMm!=null && !hit.blockedByRobot;
        if(dot.visible)dot.position.copy(lens.origin).addScaledVector(lens.direction,length-.001);
      }
      for(;i<markers.length;i++)markers[i].dot.visible=markers[i].beam.visible=false;
    };
    group.showEyeHits.dispose=()=>markers.forEach(({dot,beam})=>{release(dot);release(beam)});
  }

  async function swap(state, id) {
    const {group, wheels, defaults, original, Loader, Mesh, Box, Vector} = state;
    const token = ++state.version;
    let body, motion, boxes3d, moving = original;
    if (id !== 'rover') {
      if(id==='iq-delivery'){body=await window.mxLoadIQ(state)}else if(id==='local-go'){
        const result=await window.mxImportGo(localParts,state);
        body=result.body;
        eyeFrames[id]=result.eyes;
        magnetPosts[id]=result.pole;
      }else body = (await new Loader().loadAsync('/robot-models/' + id + '.glb')).scene;
      if (state.version !== token) return release(body);
      moving = [];
      body.traverse(node => {
        if (!node.isMesh&&!((id==='local-go'||id==='iq-delivery')&&node.name.startsWith('part-wheel-'))) return;
        node.castShadow = node.receiveShadow = true;
        if (node.name.startsWith('part-wheel-')) moving.push(node);
      });
      const drive = moving.filter(w => /^part-wheel-(L|R|drive[01])$/.test(w.name));
      if(drive.length!==2){release(body);throw Error('Missing drive axle');}
      const axle=drive[0].position.clone().sub(drive[1].position);
      if(axle.x<0)axle.negate();
      // All baked GO models face -Z. Align their driven axle to simulator X.
      body.rotation.y=Math.PI+Math.atan2(axle.z,axle.x);
      body.updateMatrixWorld(true);
      const boxes = drive.map(w => new Box().setFromObject(w,true));
      const mid = boxes.reduce((a,b) => a.add(b.getCenter(new Vector())),new Vector()).divideScalar(boxes.length);
      const track = Math.max(...boxes.map(b => Math.abs(b.getCenter(new Vector()).x-mid.x)));
      if (!(track > 0)) { release(body); throw Error('wheel'); }
      // Use a common CAD-to-field scale across GO builds. The original
      // rover's track alone enlarged long forks into the starting obstacle.
      const envelope=new Box().setFromObject(body,true);
      const reach=Math.max(envelope.max.z-mid.z,mid.z-envelope.min.z);
      const scale=group.metricField?1:Math.min(4.5,.47/track,.92/reach);
      body.scale.setScalar(scale);
      body.position.set(-mid.x, -Math.min(...boxes.map(b=>b.min.y)), -mid.z).multiplyScalar(scale);
      // Mesh simplification and imported axle poses introduce small offsets.
      // Seat each tire on the same floor before computing contact geometry.
      body.updateMatrixWorld(true);
      for(const node of moving){
        const floor=new Box().setFromObject(node,true).min.y;
        if(Math.abs(floor)<scale*.002)node.position.y-=floor/scale;
      }
      body.updateMatrixWorld(true);
      body.name = id;
      boxes3d=collisionShape(body,Box,Vector);
      motion=wheelMotion(body,moving,Box,Vector);
    }
    release(state.body);
    state.body = body;
    if(window.mxSlideData)group.userData.slideBody=id;
    group.rollCadWheels=motion;
    group.cadBoxes=boxes3d;
    attachEyes(group,body,id,Vector);
    const post=magnetPosts[id];
    group.cadPole=post?new Vector(...post).applyMatrix4(body.matrix):null;
    group.singleDrive=id==='go-shuttle'||id==='go-shuttle-sensors';
    defaults.forEach((node,i) => node.visible = !body && state.visibility[i]);
    if (body) group.add(body);
    wheels.splice(0,wheels.length,...moving);
    group.refreshEye?.();
  }

  window.mindxRobotPicker = (group,wheels,defaults,Loader,Mesh,Box,Vector) => {
    const state = {group,wheels,defaults,Loader,Mesh,Box,Vector,original:[...wheels],visibility:defaults.map(n=>n.visible),version:0};
    const controller = id => swap(state,id);
    Object.defineProperty(group,'swapMindxBody',{value:controller});
    live.add(new WeakRef(group));
    defaults.forEach(node=>node.visible=false);
    queueMicrotask(()=>{
      if(state.version)return;
      const id=group.singleTemplate&&!group.field?.id?.startsWith('custom-')?'go-shuttle-sensors':window.mxFieldBody(group.field);
      controller(id).catch(error=>{
        if(state.version!==1)return;
        console.error('CAD load failed',id,error);
        defaults.forEach((node,i)=>node.visible=state.visibility[i]);
      });
    });
  };

  const dialog = document.createElement('dialog');
  dialog.className = 'mx-picker';
  dialog.setAttribute('aria-labelledby','mx-title');
  dialog.innerHTML = `<style>
    .mx-picker{background:#f5f7fb;color:#172341;border:none;border-radius:20px;width:min(900px,94vw);max-height:88dvh;padding:24px;box-sizing:border-box;font:14px system-ui;box-shadow:0 25px 90px #10173540}
    .mx-picker::backdrop{background:#0b142e99;backdrop-filter:blur(4px)}
    .mx-picker header,.mx-picker footer{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .mx-picker h2{margin:0;font-size:23px}
    .mx-picker p{color:#495976;line-height:1.5}
    .mx-picker section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(175px,100%),1fr));gap:12px;margin:18px 0}
    .mx-picker button{display:block;height:auto;white-space:normal;color:inherit;background:white;border:1px solid #dbe1ef;border-radius:12px;padding:10px 14px;cursor:pointer;font:600 14px system-ui;text-align:left}
    .mx-picker button:is(:hover,:focus-visible,[aria-pressed=true]){border-color:#2364d7;box-shadow:0 0 0 1px #2364d7;color:#164bbb}
    .mx-picker img{display:block;width:100%;aspect-ratio:1.5;object-fit:contain}
    .mx-picker small{display:block;color:#606f88;margin-top:6px}
    .mx-picker footer button:last-child{background:#163965;color:white;margin-left:auto}
  </style><header><h2 id="mx-title">Chọn mô hình robot</h2><button aria-label="Đóng">✕</button></header>
  <p>VEX GO · Đổi thân xe 3D cho robot hai động cơ. Chương trình được giữ nguyên. Mẫu 3D chỉ hiện thiết bị có sẵn trên xe. Cảm biến mô phỏng vẫn dùng cấu hình trong Xưởng Robot.</p>
  <label>Xe Assembly VEX GO · 2 motor, 2 Gray Wheel, đầu xe hướng −Z <input type="file" accept=".json" hidden></label><button data-id="local-go">Mở JSON của tôi…</button><div role="status"></div><section></section><footer><button data-id="vex-go-super-code-base">Super Code Base · 4 bánh</button><button class="settings">Mẫu và cài đặt khác ▸</button></footer>`;
  const grid = dialog.querySelector('section'), status = dialog.querySelector('[role=status]');
  const local=document.createElement("select");
  local.setAttribute("aria-label","Dự án Assembly trên máy");
  local.style.cssText="display:block;max-width:100%;padding:10px;margin:10px 0;border:1px solid #b8cce2;border-radius:8px";
  status.before(local);
  const compatible=parts=>Array.isArray(parts)&&parts.length<=300&&
    ["228-2500-1383","269-6690-000"].every(sku=>parts.filter(p=>p?.sku===sku).length===2)&&
    parts.every(p=>[p?.rotation,p?.position].every(a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite)));
  async function projects(){
    local.disabled=true;
    local.replaceChildren(new Option("Đang đọc dự án Assembly…",""));
    try{
      const store=await import("/assembly/project-store.js");
      const rows=store.listProjects().filter(p=>!p.deletedAt&&p.platform==="vexgo"&&p.partCount>0);
      local.replaceChildren(new Option(rows.length?"Chọn xe VEX GO từ Assembly…":"Chưa có dự án VEX GO trên máy",""));
      for(const row of rows)local.add(new Option(row.title+" · "+row.partCount+" chi tiết",row.id));
      local.disabled=!rows.length;
      local.onchange=()=>{
        if(!local.value)return;
        try{
          const project=store.loadProject("vexgo",local.value);
          if(!compatible(project?.parts))throw Error();
          localParts=project.parts;
          const button=dialog.querySelector('[data-id="local-go"]');
          button.dataset.loaded="1";button.click();delete button.dataset.loaded;
        }catch{status.textContent="Cần xe VEX GO có hai motor, hai Gray Wheel và tối đa 300 chi tiết."}
        local.value="";
      };
    }catch{local.replaceChildren(new Option("Không đọc được Assembly. Hãy mở tệp JSON.",""))}
  }
  function highlight(){
    dialog.querySelectorAll('[data-id]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.id===selected)));
  }
  document.addEventListener('click',async e=>{
    const summary=e.target.closest?.('details.robot-menu > summary');
    if (!summary) return;
    e.preventDefault();
    menu=summary.parentElement;
    menu.open=false;
    document.body.append(dialog);
    dialog.showModal();
    void projects();
    highlight();
    if (catalog) return;
    status.textContent='Đang tải danh sách…';
    try {
      const rows=(await Promise.all(['shuttle','hero','classic','code-base'].map(async name=>{
        const response=await fetch('/robot-models/'+name+'.json');
        if (!response.ok && name!=='code-base') return [];
        return response.json();
      }))).flat();
      for (const [index,row] of rows.entries()) {
        if (index===0 || row.course !== rows[index-1].course) {
          const heading=document.createElement('strong');
          heading.style.gridColumn='1/-1';
          heading.textContent=row.slug==='go-code-base'?'Code Base · 4 bánh':row.slug==='go-shuttle'?'Một động cơ · Chỉ tiến và lùi':row.course==='go-competition'?'Competition · Hero Robot':'Code Base 2.0';
          grid.append(heading);
        }
        const button=document.createElement('button');
        button.dataset.id=row.slug;
        const img=new Image(), info=document.createElement('small');
        img.alt=''; img.src=row.picture;
        info.textContent=row.parts+' chi tiết'+(row.source==='VEX GO Hero Robot'?' · Tham khảo':row.note.includes('phỏng dựng')?' · Phỏng dựng':'');
        button.append(img,row.title,info);
        grid.append(button);
      }
      catalog=rows;
      if(status.textContent==='Đang tải danh sách…')status.textContent='';
      highlight();
    } catch {status.textContent='Không tải được danh sách. Hãy mở lại Robot.'}
  },true);
  {
      const button=dialog.querySelector('[data-id="local-go"]');
      const input=dialog.querySelector('input');
      input.onchange=async()=>{
        try{
          const file=input.files[0];
          if(!file||file.size>5e6)throw Error();
          const {parts}=JSON.parse(await file.text());
          if(!compatible(parts))throw Error();
          localParts=parts;
          button.dataset.loaded='1';button.click();delete button.dataset.loaded;
        }catch{status.textContent='Cần JSON Assembly VEX GO có hai motor và hai bánh Gray Wheel, tối đa 300 chi tiết.'}
        input.value='';
      };
  }
  dialog.onclick=async e=>{
    const button=e.target.closest('button');
    if (!button) return;
    const id=button.dataset.id;
    if (!id){
      dialog.close();
      if(button.classList.contains('settings'))menu.open=true;
      return;
    }
    if(id==='local-go'&&!button.dataset.loaded){
      dialog.querySelector('input').click();return;
    }
    const ticket=++request;
    status.textContent='Đang tải mô hình 3D…';
    try{
      const tasks=[];
      for (const ref of live) {
        const group=ref.deref();
        if (!group) live.delete(ref);
        else if (group.parent) tasks.push(group.swapMindxBody(id));
      }
      await Promise.all(tasks);
      if(ticket!==request)return;
      selected=id;
      window.dispatchEvent(new Event('mx-body-change'));
      try{if(id!=='local-go')localStorage.setItem(key,id)}catch{}
      highlight();
      status.textContent='';
      dialog.close();
    }catch{if(ticket===request)status.textContent='Chưa tải được mô hình 3D. Hãy thử lại.'}
  };
})();
