import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import fs from 'node:fs';
globalThis.FileReader=class{async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend()}};
const scene=new T.Scene();
function part(name,color,x,y,z,w,h,d,round=false){
 const g=round?new T.CylinderGeometry(h/2,h/2,w,32).rotateZ(Math.PI/2):new T.BoxGeometry(w,h,d);
 g.scale(.001,.001,.001);
 const m=new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.6}));
 m.name=name;m.position.set(x/1000,y/1000,z/1000);scene.add(m);
}
const ink=0x182638,red=0xec1646,white=0xeef5fe;
part('base',ink,0,24,6,100,18,122);
part('cover',white,0,45,10,94,25,107);
part('brain',ink,0,61,9,62,8,58);
part('display',0x00beda,0,66,10,40,2,26);
for(const s of [-1,1]){
 part('part-wheel-'+(s<0?'L':'R'),ink,60*s,30,0,18,60,60,true);
 part('hub',red,70*s,30,0,3,39,39,true);
 part('cap',white,72*s,30,0,2,14,14,true);
 part('guard',red,36*s,39,-51,23,30,15);
 part('rail',red,41*s,59,9,8,4,86);
}
part('caster',ink,0,10,56,12,20,20,true);
part('eye',ink,0,29,-44,26,20,21);
part('optics',0x00beda,0,19,-44,12,2,12);
part('pole',0x979ea8,0,15,-64,24,12,18);
fs.writeFileSync('public/robot-models/mindx-vr.glb',Buffer.from(await new GLTFExporter().parseAsync(scene,{binary:true})));
