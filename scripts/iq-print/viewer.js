import {Scene,PerspectiveCamera,WebGLRenderer,HemisphereLight,DirectionalLight,Mesh,MeshStandardMaterial,DoubleSide} from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {STLLoader} from 'three/addons/loaders/STLLoader.js';

window.mountPart = (host,bytes,color)=>{
 const geo=new STLLoader().parse(bytes);
 geo.center();
 geo.computeBoundingSphere();
 const r=geo.boundingSphere.radius;
 const scene=new Scene(), camera=new PerspectiveCamera(36,1,r/100,r*100);
 const renderer=new WebGLRenderer({antialias:true,alpha:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));
 const canvas=renderer.domElement;
 canvas.setAttribute('aria-label','Mô hình 3D có thể kéo xoay');
 host.replaceChildren(canvas);
 const controls=new OrbitControls(camera,canvas);
 controls.enablePan=false;
 controls.minDistance=r*.3;
 controls.maxDistance=r*18;
 const material=new MeshStandardMaterial({color,roughness:.65,side:DoubleSide});
 const light=new DirectionalLight(0xffffff,2.3);
 light.position.set(4,6,3);
 const rim=new DirectionalLight(0xc9e6ff,1.6);
 rim.position.set(-3,1,-4);
 scene.add(new Mesh(geo,material),new HemisphereLight(0xffffff,0xcbd4df,1.65),light,rim);
 const draw=()=>renderer.render(scene,camera);
 const fit=()=>r*1.12/Math.sin(Math.atan(Math.tan(Math.PI/10)*Math.min(1,camera.aspect)));
 const resize=()=>{
  const w=host.clientWidth,h=host.clientHeight;
  if(!w||!h)return;
  const old=fit();
  camera.aspect=w/h;
  camera.position.multiplyScalar(fit()/old);
  camera.updateProjectionMatrix();
  renderer.setSize(w,h,false);
  draw();
 };
 function view(i){
  camera.position.set(...[[1,.78,1.4],[0,0,1],[1,0,0],[0,1,.00001],[0,0,-1]][i]).setLength(fit());
  controls.update();draw();
 }
 controls.addEventListener('change',draw);
 view(0);resize();
 const observer=new ResizeObserver(resize);
 observer.observe(host);
 return {view,dispose(){
  observer.disconnect();controls.dispose();geo.dispose();material.dispose();
  renderer.dispose();renderer.forceContextLoss();canvas.remove();
 }};
};
