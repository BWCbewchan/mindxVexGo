// GO and IQ: the two bore lands are separated by half a 12.7 mm pitch.
// Only external tips with measured extra travel expose more than one layer.
const pitch=6.35, tolerance=.25;
export function layeredPin(pin){
 return pin?.kind==='pin'&&!pin.profile&&!pin.internalFace&&pin.maxDepth-pin.depth>=pitch-tolerance;
}
export function pinLayers(pin,limit=pin.maxDepth){
 const depths=[];
 if(!layeredPin(pin))return depths;
 for(let d=pin.maxDepth;d>=pin.depth-tolerance;d-=pitch){
  if(d<=limit+tolerance)depths.unshift(+d.toFixed(5));
 }
 return depths;
}
// A part already at the tip blocks access to deeper, apparently empty seats.
export function remainingDepth(contact,hole){
 return contact.depth-Math.max(pitch,(hole.depth||0)+1.778);
}
export function layerLimits(contacts,byId,refs){
 const limits=new Map();
 for(const c of contacts){
  const pin=refs[byId.get(c.target)?.sku]?.find(r=>r.id===c.targetRef);
  if(!layeredPin(pin))continue;
  const hole=refs[byId.get(c.part)?.sku]?.find(r=>r.id===c.sourceRef);
  if(!hole)continue;
  const key=c.target+'|'+pin.id;
  limits.set(key,Math.min(limits.get(key)??pin.maxDepth,remainingDepth(c,hole)));
 }
 return limits;
}

// At first contact keep the default inner seat. Once the user pushes the
// pin through the face, follow the nearest reachable land along the axis.
export function dragSeat(pin,limit,axial){
 if(!layeredPin(pin)||axial<pin.depth/2)return limit;
 return pinLayers(pin,limit).reduce((best,d)=>Math.abs(d-axial)<Math.abs(best-axial)?d:best,limit);
}
