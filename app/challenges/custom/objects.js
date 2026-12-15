export const palette={red:'#ee394b',blue:'#3375df',green:'#17a579',yellow:'#ffbc26',black:'#202c3e',white:'#f8fbff'};
export function spec(kind,index,options={}){
 const sizes={disc:[.42,.06],crate:[.76,.65],post:[.8,1],wall:[.95,.65]};
 const [size,h]=sizes[kind]||[1,.006];
 const fallback=kind==='disc'?['red','blue','green'][Math.max(0,index)%3]:({crate:'green',post:'yellow',wall:'blue',line:'black'})[kind]||kind;
 const color=Object.hasOwn(palette,options.color)?options.color:fallback;
 const width=Math.min(1,Math.max(.25,Number(options.size)||size));
 const height=sizes[kind]&&kind!=='disc'?Math.min(1.6,Math.max(.2,Number(options.height)||h)):h;
 const shape=kind==='disc'||kind==='post'||kind==='crate'&&options.round?'disc':undefined;
 const depth=shape?width:Math.min(1,Math.max(.15,Number(options.depth)||size));
 return {color,width,depth,height,shape};
}
// Contrasting packing straps on a box or reinforcement hoops on a drum.
export function trimCargo(body,obj,Mesh,Box,Cylinder,Material,own){
 const {width:w,depth:d,height:h}=obj;
 const band=own(new Material({color:0xffebbf})),edge=own(new Material({color:0x253953}));
 function add(geometry,material,y=0){
  const part=new Mesh(own(geometry),material);
  part.position.y=y;body.add(part);
 }
 if(obj.shape==='disc'){
  for(const s of [-1,1])add(new Cylinder(w*.51,w*.51,h*.085,32),edge,s*h*.34);
  add(new Cylinder(w*.51,w*.51,h*.15,32),band);
  add(new Cylinder(w*.22,w*.22,.008,24),band,h/2);
 }else{
  for(const s of [-1,1])add(new Box(w+.006,h*.08,d+.006),edge,s*h*.45);
  add(new Box(w*.15,h+.012,d+.018),band);
  add(new Box(w+.018,h+.016,d*.15),band);
 }
}
