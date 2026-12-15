import {PLATFORM} from './platform.js';
import * as THREE from 'three';
import {seatedConnections,reviewMechanics} from './assembly-review.js?v=hub-1';
import {kitInventory,KIT_SOURCE} from './kit-inventory.js';

export function installAssemblyAssistant(api){
 const make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;},button=(label,fn)=>{const b=make('button',label);b.type='button';b.onclick=fn;return b;};
 const panel=make('section');panel.id='connection-review';panel.className='assistant-section';document.getElementById('precision-fields').after(panel);
 const inventory=make('details');inventory.id='kit-inventory';inventory.className='assistant-section';inventory.append(make('summary','Linh kiện dự án'));document.querySelector('.library h2').after(inventory);
 const controls=make('details');controls.className='inspection-tools';const summary=make('summary','Góc nhìn');controls.append(summary);const viewBody=make('div');viewBody.className='inspection-body';controls.append(viewBody);api.canvas.parentNode.append(controls);
 const views={front:[0,.1,1],rear:[0,.1,-1],left:[-1,.1,0],right:[1,.1,0],top:[0,1,.001],bottom:[0,-1,.001]},labels={front:'Trước',rear:'Sau',left:'Trái',right:'Phải',top:'Trên',bottom:'Dưới'};
 let orthographic=false,orthoSpan=.25;const perspectiveProjection=api.camera.updateProjectionMatrix.bind(api.camera);
 function projection(){const half=orthoSpan/(2*api.camera.zoom),width=half*(api.camera.aspect||1);api.camera.left=-width;api.camera.right=width;api.camera.top=half;api.camera.bottom=-half;api.camera.projectionMatrix.makeOrthographic(-width,width,half,-half,api.camera.near,api.camera.far);api.camera.projectionMatrixInverse.copy(api.camera.projectionMatrix).invert();}
 function frame(ids,direction,allowPreview=false){if(api.blocked()&&!allowPreview)return;if(!allowPreview)api.closePreviews();const bounds=new THREE.Box3();for(const [id,obj] of api.objects)if((!ids||ids.includes(id))&&obj.visible)bounds.union(api.bounds(obj));if(bounds.isEmpty())return;const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3()),aspect=api.camera.aspect||1,halfFov=THREE.MathUtils.degToRad(api.camera.fov/2),distance=Math.max(.04,size.length()/(2*Math.tan(halfFov)*Math.min(1,aspect))*1.15),damping=api.orbit.enableDamping;api.orbit.enableDamping=false;api.orbit.update();api.orbit.target.copy(center);api.camera.position.copy(center).addScaledVector(new THREE.Vector3(...direction).normalize(),distance);if(orthographic){orthoSpan=Math.max(.02,size.length()*1.15/Math.min(1,aspect));api.camera.zoom=1;projection();}api.orbit.update();api.orbit.enableDamping=damping;}
 for(const [id,label] of Object.entries(labels))viewBody.append(button(label,()=>frame(null,views[id])));
 const ortho=button('Chiếu vuông góc',()=>{if(api.blocked())return;orthographic=!orthographic;api.camera.isPerspectiveCamera=!orthographic;api.camera.isOrthographicCamera=orthographic;api.camera.zoom=1;api.camera.updateProjectionMatrix=orthographic?projection:perspectiveProjection;ortho.setAttribute('aria-pressed',String(orthographic));frame(null,api.camera.position.clone().sub(api.orbit.target).toArray());api.camera.updateProjectionMatrix();});ortho.setAttribute('aria-pressed','false');viewBody.append(ortho);
 viewBody.append(button('Tập trung chi tiết',()=>frame(api.selection(),api.camera.position.clone().sub(api.orbit.target).toArray())));
 let transparent=false,isolated=false,isolatedIds=new Set(),materials=[];
 const xray=button('Làm trong phần che',()=>{if(api.blocked())return;transparent=!transparent;xray.setAttribute('aria-pressed',String(transparent));applyTransparency();});xray.setAttribute('aria-pressed','false');
 const isolate=button('Chỉ xem phần chọn',()=>{if(api.blocked())return;isolated=!isolated;isolatedIds=new Set(api.selection());if(isolated&&!isolatedIds.size){isolated=false;api.status('Chọn chi tiết hoặc cụm trước.');}isolate.setAttribute('aria-pressed',String(isolated));});isolate.setAttribute('aria-pressed','false');
 function clearMaterials(){for(const [mesh,original,clones] of materials){mesh.material=original;clones.forEach(m=>m.dispose());}materials=[];}
 function applyTransparency(){clearMaterials();if(!transparent)return;const ids=new Set(api.selection());for(const [id,obj] of api.objects)if(!ids.has(id))obj.traverse(mesh=>{if(!mesh.isMesh||mesh.userData.cable)return;const original=mesh.material,clones=(Array.isArray(original)?original:[original]).map(m=>{const clone=m.clone();clone.transparent=true;clone.opacity=.18;clone.depthWrite=false;return clone;});mesh.material=Array.isArray(original)?clones:clones[0];materials.push([mesh,original,clones]);});}
 viewBody.append(xray,isolate);const reset=button('Khôi phục góc nhìn',()=>{transparent=isolated=false;clearMaterials();xray.setAttribute('aria-pressed','false');isolate.setAttribute('aria-pressed','false');api.fit();});viewBody.append(reset);
 let stamp=null,connections=[],mechanics=[];
 function data(){const current=JSON.stringify(api.project().parts);if(current!==stamp){stamp=current;connections=seatedConnections(api.project().parts,api.references);mechanics=reviewMechanics(api.project().parts,api.references,connections);}return {connections,mechanics};}
 let renderedConnections=null,renderedSelection=null,inventoryStamp='';
 function render(){
  // Layers/Guide selection does not require rebuilding the hidden Properties
  // panel or serializing all CAD poses. Keep transparency responsive separately.
  if(panel.closest('[hidden]')){if(transparent)applyTransparency();renderInventory();return;}
  const project=api.project(),{connections,mechanics}=data(),selection=api.selected();
  if(connections!==renderedConnections||selection!==renderedSelection){
  renderedConnections=connections;renderedSelection=selection;panel.replaceChildren(make('h3','Khớp lắp & giữ trục'));const selected=project.parts.find(p=>p.id===selection);
  if(selected){const contacts=connections.filter(c=>c.part===selected.id||c.target===selected.id),pins=new Set(contacts.map(c=>`${c.target}:${c.targetRef}`));panel.append(make('p',`${pins.size} chốt / đầu trục đã khớp theo CAD`));
   if(!contacts.length)panel.append(make('p','Chưa nhận diện khớp đã cắm. Chọn dấu + tại lỗ/chốt hoặc đưa đến khớp tương thích.'));
   for(const c of contacts){const row=button(`${c.part===selected.id?'Lỗ '+c.sourceRef:'Đầu '+c.targetRef} ↔ ${api.name(project.parts.find(p=>p.id===(c.part===selected.id?c.target:c.part)))} · ${c.depth.toFixed(2)} mm`,()=>{api.select(c.part===selected.id?c.target:c.part);});row.className='connection-row';panel.append(row);}
  }else panel.append(make('p','Chọn chi tiết để xem lỗ, đầu trục và độ sâu từng khớp.'));
  const all=make('details');
  all.open=!selected||mechanics.some(i=>i.ids.includes(selected.id));
  all.append(make('summary',mechanics.length?'Kiểm tra toàn mô hình · '+mechanics.length+' cảnh báo':'Không phát hiện lỗi khớp'));
  for(const issue of mechanics){
   const row=button(issue.message,()=>{if(!api.blocked())api.focusIssue(issue);});
   row.className='mechanical-warning';
   row.title='Chọn và phóng tới vị trí cần kiểm tra';
   all.append(row);
   if(issue.additions?.length){
    const fix=button('Bổ sung '+issue.additions.length+' trụ xanh',()=>api.repairHub(issue));
    fix.className='primary';all.append(fix);
   }
  }
  panel.append(all);
  panel.append(make('small','Khớp CAD là kiểm tra hình học; độ bền cần thử với bộ thật.'));
  applyTransparency();
  }
  renderInventory();
 }
 function renderInventory(){
  if(!inventory.open)return;
  const project=api.project(),catalog=api.catalog(),key=JSON.stringify([catalog.length,project.kit,project.parts.map(part=>part.sku)]);
  if(key===inventoryStamp)return;
  inventoryStamp=key;
  let body=inventory.querySelector('.kit-rows');if(!body){body=make('div');body.className='kit-rows';inventory.append(body);}body.replaceChildren();const rows=kitInventory(project.parts,api.catalog(),project.kit||null);let last='';
  for(const row of rows){if(row.category!==last){last=row.category;body.append(make('h4',last));}const item=make('div');item.className='kit-row';item.classList.toggle('over-quota',row.remaining!==null&&row.remaining<0);item.append(make('span',row.name),make('strong',`${row.used} / ${row.available??'?'}`));item.title=row.available===null?'Chưa xác minh số lượng trong bộ':row.remaining<0?`Thiếu ${-row.remaining}`:`Còn ${row.remaining}`;body.append(item);if(row.integrated)body.append(make('small',`${row.integrated} lốp đã nằm trong CAD Gray Wheel, tính riêng khi chuẩn bị bộ thật.`));}
  if(!rows.length)body.append(make('p','Chưa dùng linh kiện.'));const source=make('a','Nguồn linh kiện VEX');source.href=PLATFORM.id==='vexgo'?KIT_SOURCE:'https://www.vexrobotics.com/iq/1st-gen';source.target='_blank';source.rel='noopener';body.append(source,make('small','Dấu ? = chưa xác minh số lượng bộ kit / biến thể CAD.'));
 }
 inventory.addEventListener('toggle',renderInventory);
 document.addEventListener('assembly-inspector-change',render);
 return {render,data,visible:id=>!isolated||isolatedIds.has(id),reset:()=>{transparent=isolated=false;clearMaterials();xray.setAttribute('aria-pressed','false');isolate.setAttribute('aria-pressed','false');},frame,
  fitProjection(){if(!orthographic)return;const bounds=new THREE.Box3();for(const obj of api.objects.values())if(obj.visible)bounds.union(api.bounds(obj));if(bounds.isEmpty())return;orthoSpan=Math.max(.02,bounds.getSize(new THREE.Vector3()).length()*1.15/Math.min(1,api.camera.aspect||1));api.camera.zoom=1;projection();},
  projectionState:()=>({orthographic,orthoSpan,zoom:api.camera.zoom}),restoreProjection(value){if(!value)return;orthographic=!!value.orthographic;orthoSpan=value.orthoSpan||.25;api.camera.zoom=value.zoom||1;api.camera.isPerspectiveCamera=!orthographic;api.camera.isOrthographicCamera=orthographic;api.camera.updateProjectionMatrix=orthographic?projection:perspectiveProjection;api.camera.updateProjectionMatrix();ortho.setAttribute('aria-pressed',String(orthographic));}
 };
}
