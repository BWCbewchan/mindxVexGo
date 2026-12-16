import {layeredPin} from './pin-layers.js?v=114';
// VEX GO distinguishes a torque-transmitting square drive from a free-spinning
// square shaft in a round bore. A round peg must never enter a square socket.
import {PLATFORM_ID} from './platform.js';
import {partSource} from './part-source.js';
export function compatibleReferences(a,b,skuA,skuB){
 if(!a||!b||a.internalFace||b.internalFace||a.kind===b.kind)return false;
 if(a.excludedPartSkus?.includes(skuB)||b.excludedPartSkus?.includes(skuA))return false;
 const sourceA=partSource(PLATFORM_ID,skuA),sourceB=partSource(PLATFORM_ID,skuB);skuA=sourceA.id;skuB=sourceB.id;
 // Collared shafts drive the motor with their short tip; wheels belong on
 // the long free section, even when both ends fit a square socket geometrically.
 const wheelSkus=['228-2500-1383','228-2500-1384'];
 if((sourceA.platform==='vexgo'||sourceB.platform==='vexgo')&&(a.id==='short-drive-end'&&wheelSkus.includes(skuB)||b.id==='short-drive-end'&&wheelSkus.includes(skuA)))return false;
 if((sourceA.platform==='vexiq'||sourceB.platform==='vexiq')&&(a.id==='motor-output'&&b.driveRole==='long'||b.id==='motor-output'&&a.driveRole==='long'))return false;
 if(a.excludedProfiles?.includes(b.profile)||b.excludedProfiles?.includes(a.profile))return false;
 if(a.profile==='iq-chain-hinge'||b.profile==='iq-chain-hinge')return a.profile===b.profile&&skuA==='228-2500-230'&&skuB==='228-2500-230';
 if(a.profile==='iq-balloon-rim'||b.profile==='iq-balloon-rim')return a.profile===b.profile&&a.width===b.width;
 if(a.profile==='lego-stud'||b.profile==='lego-stud')return a.profile==='lego-stud'&&b.profile==='lego-stud';
 const squarePin=ref=>['square-drive','lego-cross'].includes(ref.profile)&&ref.kind==='pin';
 const squareSocket=ref=>['square-drive','lego-cross'].includes(ref.profile)&&ref.kind==='hole';
 if(squarePin(a)&&squareSocket(b)||squarePin(b)&&squareSocket(a))return Math.abs(a.width-b.width)<.1;
 const squareToRound=(pin,hole)=>squarePin(pin)&&hole.kind==='hole'&&!hole.profile&&hole.radius>=2&&hole.radius<=2.6;
 if(squareToRound(a,b)||squareToRound(b,a))return true;
 if(a.profile||b.profile)return false;
 return ['hole','pin'].includes(a.kind)&&['hole','pin'].includes(b.kind)&&Math.abs(a.radius-b.radius)<=.25&&Math.min(a.radius,b.radius)<=2.6;
}
export function insertionLimit(a,b,previous=0){
 if(['square-drive','lego-cross'].includes(a.profile)&&a.profile===b.profile){
  const pin=a.kind==='pin'?a:b,hole=pin===a?b:a;
  if(hole.id!=='motor-output')return pin.maxDepth??pin.depth;
  return Math.min(a.maxDepth??a.depth,b.maxDepth??b.depth);
 }
 if(['square-drive','lego-cross'].includes(a.profile)||['square-drive','lego-cross'].includes(b.profile)){
  const pin=['square-drive','lego-cross'].includes(a.profile)?a:b;
  const hole=pin===a?b:a;
  // A shaft passes through a beam bearing; bore thickness is not travel length.
  if(pin.kind==='pin'&&hole.kind==='hole')return pin.maxDepth??pin.depth;
  return Math.min(pin.maxDepth??pin.depth,hole.depth??Infinity);
 }
 const pin=a.kind==='pin'?a:b.kind==='pin'?b:null;
 if(pin&&Number.isFinite(pin.depth)&&pin.depth>=0)return pin.maxDepth??pin.depth;
 const depths=[a.depth,b.depth].filter(value=>Number.isFinite(value)&&value>=0);
 return depths.length?Math.max(...depths):Math.max(0,previous);
}
export function recommendedInsertionDepth(a,b,skuA,skuB){
 skuA=partSource(PLATFORM_ID,skuA).id;skuB=partSource(PLATFORM_ID,skuB).id;
 const limit=insertionLimit(a,b);
 const pin=a.kind==='pin'?a:b.kind==='pin'?b:null;
 // Seat the moving IQ pin to its collar. A moving beam can still use either station.
 if(layeredPin(a))return limit;
 // Leave room for the material between the CAD bore reference and the hub face.
 if(pin?.id==='idler-drive-tip')return Math.min(limit-.95,(pin===a?b:a).depth);
 const wheel=['228-2500-1383','228-2500-1384'].includes(skuA)||['228-2500-1383','228-2500-1384'].includes(skuB);
 if(wheel&&pin?.maxDepth&&!pin.profile)return Math.max(0,limit-.3);
 if(a.profile||b.profile){const hole=a.kind==='hole'?a:b;return Math.max(0,hole.id!=='motor-output'?(wheel?Math.max(0,limit-.3):Math.min(limit,hole.depth)):limit);}
 const depths=[a.depth,b.depth].filter(value=>Number.isFinite(value)&&value>=0);
 return depths.length?Math.min(limit,...depths):Math.max(0,limit);
}

// Distances are measured inward from each shaft end. A mounted bore spans
// [depth - thickness, depth]. Opposite ends therefore have independent stops.
export function shaftStop(occupied,owner,ref){
 return occupied?.stops?.get(owner.id+'|'+ref.id)??Infinity;
}
export function shaftTravel(occupied,owner,pin,hole){
 const limit=insertionLimit(pin,hole);
 if(!['square-drive','lego-cross'].includes(pin.profile))return limit;
 const stop=shaftStop(occupied,owner,pin);
 return Math.min(limit,stop);
}

// Automatic mounting uses the transmission bore. Auxiliary holes remain
// available for manual selection and for ordinary round connector pins.
const freeHubs=new Set(['1384','2191','451','245','1413'].map(n=>'228-2500-'+n));
const hubCache=new WeakMap();
export function driveBorePriority(shaft,hole,sku,rows){
 if(shaft?.kind!=='pin'||shaft.profile!=='square-drive'||hole?.kind!=='hole')return 0;
 if(hole.profile==='square-drive')return 2;
 if(!rows)return 0;
 let keyed=hubCache.get(rows);
 if(keyed===undefined){
  keyed=rows.some(r=>r.kind==='hole'&&r.profile==='square-drive'&&!r.internalFace);
  hubCache.set(rows,keyed);
 }
 if(keyed)return -1;
 const id=partSource(PLATFORM_ID,sku).id;
 const flywheel=id==='228-2500-1402';
 if(!flywheel&&!freeHubs.has(id))return 0;
 // The flywheel is drawn about an offset axis in the IQ CAD file.
 const [x,y,z]=hole.point,[nx,ny,nz]=hole.normal;
 const dx=x-(flywheel?80.16089:0),dz=z-(flywheel?30.35426:0);
 const t=dx*nx+y*ny+dz*nz;
 return Math.hypot(dx-t*nx,y-t*ny,dz-t*nz)<.2&&hole.depth>1?1:-1;
}
export function shaftSeatDepth(shaft,hole,travel,axial){
 // At first contact insert the bore onto the shaft, then follow the drag.
 if(shaft.profile!=='square-drive')return Math.max(0,Math.min(travel,axial));
 return Math.min(travel,Math.max(hole.depth,axial));
}
