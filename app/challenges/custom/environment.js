// Shared by the editor and RoboCode. Only the scene graph receives scenery.
export function buildSurroundings(T,scene,light,ambient,options={}){
 const themes={
  park:[0xbce5fb,0x88bb78,0x478b55,0x276958],
  city:[0xc6d7ea,0x8297af,0x486883,0x344d70],
  desert:[0xffe1b9,0xeeb877,0xbf663e,0x974937],
  alpine:[0xd8edff,0xc8e1ea,0x60949b,0x2a6170]
 };
 const theme=options?.theme;
 const colors=Object.hasOwn(themes,theme)?themes[theme]:null;
 const group=new T.Group();
 group.name='FieldEnvironment';
 scene.add(group);
 const evening=options?.light==='sunset',night=options?.light==='night';
 scene.background.set(night?0x202e53:evening?0xffc4a5:colors?.[0]??0xe4edf6);
 light.color.set(night?0xb3ccff:evening?0xffc38b:0xfff8e8);
 light.intensity=night?1.15:evening?2:2.4;
 ambient.intensity=night?1.1:1.75;
 if(!colors)return group;
 const meshes=new Map(),batches=new Map();
 function shape(kind,x,y,z,w,h,d,color){
  if(!meshes.has(kind))meshes.set(kind,kind==='box'?new T.BoxGeometry():new T.CylinderGeometry(kind==='cone'?0:.5,.5,1,8));
  if(!batches.has(color))batches.set(color,[]);
  const geometry=meshes.get(kind),pos=geometry.attributes.position;
  const coords=batches.get(color);
  for(const index of geometry.index.array){
   coords.push(x+w*pos.getX(index),y+h*(pos.getY(index)+.5),z+d*pos.getZ(index));
  }
 }
 const box=(...args)=>shape('box',...args);
 box(0,-.42,0,96,.18,96,colors[1]);
 for(const side of [-1,1]){
  box(side*8.5,-.22,0,.68,.18,17.68,0xe3ded0);
  box(0,-.22,side*8.5,16.32,.18,.68,0xe3ded0);
 }
 // Deterministic placement keeps existing props fixed when density changes.
 const count=[3,6,9].includes(options?.density)?options.density:6;
 for(let side=0;side<4;side++)for(let j=0;j<count;j++){
  const i=side*9+j,offset=((j*5)%9-4)*2.15,sign=side<2?-1:1;
  const edge=sign*(9.85+(i*7%5)*.36);
  const x=side%2?edge:offset,z=side%2?offset:edge;
  const h=(.84+(i*11%7)*.14)*(sign>0?.64:1);
  if(theme==='city'){
   box(x,-.24,z,1.38,h*1.55,1.38,colors[2+i%2]);
   box(x,h*1.55-.24,z,1.45,.1,1.45,0xe4edf5);
   if(i%3===0)box(x,h*1.55-.14,z,.72,.18,.55,colors[3]);
   for(let k=0;k<Math.ceil(h*2);k++)for(let col=-1;col<=1;col++){
    const tint=night?((i+k+col)%3?0xffd782:0x769bd0):0x9ed8ec;
    box(x+col*.38,.04+k*.44,z,.22,.2,1.394,tint);
    box(x,.04+k*.44,z+col*.38,1.394,.2,.22,tint);
   }
  }else if(theme==='desert'){
   if(i%3===0){
    box(x,-.24,z,.29,h,.29,0x277960);
    box(x+.22,h*.28-.24,z,.55,.18,.2,0x277960);
    box(x+.43,h*.28-.24,z,.17,.42,.19,0x277960);
   }else{
    shape('rock',x,-.24,z,1.65,h*.46,1.45,colors[3]);
    shape('rock',x,h*.46-.24,z,1.32,h*.25,1.17,colors[2]);
   }
  }else{
   box(x,-.24,z,.2,.55,.2,0x855336);
   shape('cone',x,.05,z,1.5,h*.97,1.5,colors[3]);
   shape('cone',x,h*.39,z,1.17,h*.9,1.17,theme==='alpine'?0xf9ffff:colors[2]);
  }
 }
 // Bake static props once per material, using the host renderer's own Three
 // version in both the standalone frame and the editor.
 const Attribute=meshes.get('box').attributes.position.constructor;
 for(const [color,coords] of batches){
  const geometry=new T.BoxGeometry();
  geometry.clearGroups();geometry.setIndex(null);
  geometry.deleteAttribute('uv');geometry.deleteAttribute('normal');
  geometry.setAttribute('position',new Attribute(new Float32Array(coords),3));
  geometry.computeVertexNormals();
  const glow=night&&(color===0xffd782||color===0x769bd0);
  const material=new T.MeshStandardMaterial({color,roughness:.95,emissive:glow?color:0,emissiveIntensity:.7});
  const mesh=new T.Mesh(geometry,material);
  mesh.receiveShadow=true;
  group.add(mesh);
 }
 for(const geometry of meshes.values())geometry.dispose();
 return group;
}
