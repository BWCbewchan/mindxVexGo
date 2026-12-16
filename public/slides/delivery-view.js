import {OrbitControls} from '/assembly/vendor/addons/controls/OrbitControls.js'
export function deliveryView(T,renderer,scene,vehicle,localBox,drawNotice){
 const camera=new T.OrthographicCamera(-4,4,3,-3,.1,60);
 camera.position.set(3.5,9.8,9.2);camera.lookAt(3.5,0,3);
 const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(3.5,0,3);
 controls.enablePan=false;controls.minZoom=.65;controls.maxZoom=2;
 scene.background=new T.Color(0xe9eefb);
 const shadow=new T.Mesh(new T.PlaneGeometry(7,6),new T.MeshStandardMaterial({color:0xdbe5f1,roughness:1}));
 shadow.rotation.x=-Math.PI/2;shadow.position.set(3.5,-.02,3);scene.add(shadow);
 const points=[];
 for(let x=0;x<=7;x++)points.push(x,0,0,x,0,6);
 for(let z=0;z<=6;z++)points.push(0,0,z,7,0,z);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));
 scene.add(new T.LineSegments(g,new T.LineBasicMaterial({color:0x9eaec9})));
 const localCenter=localBox.getCenter(new T.Vector3());
 vehicle.position.set(-localCenter.x,-localBox.min.y,-localCenter.z);
 const robot=new T.Group();robot.add(vehicle);robot.scale.setScalar(1.45);scene.add(robot);
 function badge(p,text,color){
  const marker=new T.Mesh(new T.CircleGeometry(.24,40),new T.MeshBasicMaterial({color}));
  marker.rotation.x=-Math.PI/2;marker.position.set(p.x,.013,p.z);scene.add(marker);
  const sheet=document.createElement('canvas');sheet.width=256;sheet.height=128;
  const ctx=sheet.getContext('2d');ctx.font='bold 68px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.fillText(text,128,64);
  const texture=new T.CanvasTexture(sheet);texture.colorSpace=T.SRGBColorSpace;
  const label=new T.Mesh(new T.PlaneGeometry(.43,.24),new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}));
  label.rotation.x=-Math.PI/2;label.position.set(p.x,.02,p.z);scene.add(label);
 }
 let nextDraw=0;
 const draw=()=>{
  if(nextDraw)return;
  nextDraw=requestAnimationFrame(()=>{nextDraw=0;renderer.render(scene,camera);});
 };
 function resize(){
  if(!innerWidth||!innerHeight)return;
  const ratio=innerWidth/innerHeight,py=Math.max(3.45,4.2/ratio);
  camera.left=-py*ratio;camera.right=py*ratio;camera.top=py;camera.bottom=-py;camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);draw();
 }
 controls.addEventListener('change',draw);window.addEventListener('resize',resize);resize();
 document.querySelector('button').onclick=()=>{camera.position.set(3.5,9.8,9.2);camera.zoom=1;controls.update();resize()};
 let layoutReady=false;
 window.addEventListener('message',event=>{
  if(event.source!==parent||event.origin!==location.origin||event.data?.channel!=='slide-delivery-pose')return;
  const {pose,course}=event.data;
  if(!pose||![pose.x,pose.z,pose.heading].every(Number.isFinite))return;
  if(!layoutReady&&course){
   badge(course.start,'A',0x283d91);
   course.goals.forEach((p,i)=>badge(p,i===course.goals.length-1?'ĐÍCH':'CP'+(i+1),i===course.goals.length-1?0x9b2468:0x234f93));
   for(const p of course.obstacles){
    const o=new T.Mesh(new T.BoxGeometry(.5,.27,.5),new T.MeshStandardMaterial({color:0xb3313f}));
    o.position.set(p.x,.135,p.z);scene.add(o);
   }
   layoutReady=true;
  }
  robot.position.set(pose.x,0,pose.z);robot.rotation.y=-pose.heading*Math.PI/180;
  window.deliveryPose={x:pose.x,z:pose.z,heading:pose.heading};
  draw();
 });
 if(!renderer.getContext().isContextLost())drawNotice();
}
