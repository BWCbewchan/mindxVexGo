// Training maps have a translated origin at the start, not the floor centre.
window.mxTrainingFrame=function(objects){
 const walls=objects.filter(o=>o.id?.startsWith('training-border-'));
 if(walls.length!==4)return null;
 const edges=walls.flatMap(o=>[-1,1].map(k=>({x:o.x+k*o.width/2,z:o.z+k*o.depth/2})));
 const xs=edges.map(p=>p.x),zs=edges.map(p=>p.z);
 const left=Math.min(...xs),right=Math.max(...xs),near=Math.min(...zs),far=Math.max(...zs);
 const x=(left+right)/2,z=(near+far)/2,width=right-left,depth=far-near;
 const height=Math.max(1.2,...walls.map(o=>o.height));
 return {x,z,width,depth,edges,
  grid(Grid){
   // RoboCode uses metres. Keep the original metre lines as counting guides.
   const cell=200/1000;
   const divisions=2*Math.ceil(Math.max(width,depth)/(2*cell));
   const mesh=new Grid(divisions*cell,divisions,0xb3c6db,0xd4e0ed);
   const pos=mesh.geometry.attributes.position;
   const colors=mesh.geometry.attributes.color;
   const center=divisions/2*4;
   for(let i=0;i<pos.count;i++){
    // GridHelper emits four vertices per pair of perpendicular lines.
    if((Math.floor(i/4)-divisions/2)%5===0)colors.copyAt(i,colors,center);
    pos.setX(i,Math.max(-width/2,Math.min(width/2,pos.getX(i))));
    pos.setZ(i,Math.max(-depth/2,Math.min(depth/2,pos.getZ(i))));
   }
   mesh.position.set(x,0,z);
   return mesh;
  },
  fit(camera,controls){
   // Fit the projected corners, accounting for perspective on the near edge.
   const tilt=.55, yaw=.19, c=Math.cos(tilt),s=Math.sin(tilt);
   const a=Math.sin(yaw),b=Math.cos(yaw);
   const tan=Math.tan(camera.fov*Math.PI/360)/camera.zoom;
   const aim=height/2;
   let distance=0;
   const corners=[];
   for(const dx of [-width/2,width/2])for(const dz of [-depth/2,depth/2])for(const dy of [-aim,aim]){
    const along=dx*a-dz*b;
    corners.push([dx*b+dz*a,s*dy-c*along,s*along+c*dy]);
    const extent=Math.max(Math.abs(dx*b+dz*a)/camera.aspect,Math.abs(s*dy-c*along));
    distance=Math.max(distance,s*along+c*dy+1.065*extent/tan);
   }
   // Translate parallel to the image plane so the projected outline is centred.
   const shift=(axis)=>{
    let low=0,high=0;
    for(let k=0;k<5;k++){
     const projected=corners.map(p=>(p[axis]-low)/(distance-p[2]));
     high=(Math.max(...projected)+Math.min(...projected))*.5;
     low+=high*distance;
    }
    return low;
   };
   const right=shift(0),up=shift(1);
   const tx=x+b*right-a*c*up,ty=aim+s*up,tz=z+a*right+b*c*up;
   camera.far=Math.max(100,distance*2);
   camera.updateProjectionMatrix();
   controls.maxDistance=Math.max(18,distance*1.6);
   controls.target.set(tx,ty,tz);
   camera.position.set(tx+distance*s*a,ty+distance*c,tz-distance*s*b);
  }
 };
};
