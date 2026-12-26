const assert=require('node:assert/strict');
const fs=require('node:fs');
const src=fs.readFileSync('public/controller-bridge.js','utf8');
const create=require('node:vm').runInNewContext('('+src.slice(src.indexOf('function createPortMonitor'),src.indexOf('  const requireModule'))+')');
let online=true,time=0;
const m=create(()=>online,()=>time);
const packet=(portNumber,deviceID,velocity=0,updateCounter=0)=>({portNumber,deviceID,velocity,updateCounter,position:90});
const update=(...ports)=>m.update({}, {ports});
// Reproduce the fixed Code Base labels with all four counters advancing.
for(let n=0;n<3;n++){
 time+=100;
 update(packet(0,32,0,n),{...packet(1,128,0,n),state:0},packet(2,16,0,n),packet(3,32,0,n));
 assert.deepEqual([...m.read()],Array(4).fill('Chưa xác định'));
}
update(packet(1,32),packet(2,32));
assert.equal(m.read()[1],'Chưa xác định');
time+=100;
update({...packet(1,32,0,1),position:115},{...packet(2,32,0,1),position:50});
assert.match(m.read()[1],/Motor · 115/);
assert.match(m.read()[2],/Motor · 50/);
assert.equal(m.read()[0],'Chưa xác định');
for(let n=2;n<9;n++){time+=900;update({...packet(1,32,0,n),position:115})}
assert.equal(m.read()[1],'Chưa xác định');
assert.equal(m.read()[2],'Chờ tín hiệu');
online=false;assert.equal(m.read().length,0);online=true;
console.log('PASS no preset labels, independent encoder changes at 2/3, expiry');
const eye={foundObject:true};
assert.equal(m.eye(eye),null);
m.update({proximity:120},{ports:[]});
for(const color of ['Red','Green','Blue']){
 const reading=m.eye({...eye,['detects'+color]:true});
 assert.equal(reading.object,true);
 assert.equal(reading.color,color.toLowerCase());
}
assert.equal(m.eye({foundObject:false}).object,false);
assert.equal(m.eye(eye).color,'');
const sensor={proximity:128};
m.update(sensor,{ports:[]});
time+=2600;
m.update(sensor,{ports:[packet(1,32)]});
assert.equal(m.eye(eye),null);
m.update({proximity:0,hue:0,brightness:0},{ports:[]});
assert.equal(m.eye(eye),null);
m.update({proximity:100},{ports:[]});
assert.equal(m.eye(eye).object,true);
time+=2600;
assert.equal(m.eye(eye),null);
online=false;
assert.equal(m.eye(eye),null);
console.log('PASS Eye object, RGB, unknown, stale and offline');

online=true;update({...packet(2,32),flags:2});
assert.match(m.read()[2],/Kiểm tra thiết bị/);
update({...packet(2,32),flags:16});
assert.match(m.read()[2],/kẹt trục/i);
update({...packet(2,32),flags:128});
assert.equal(m.read()[2],'Chưa xác định');
update({...packet(2,128),state:0});
update({...packet(2,128,0,1),state:1});
assert.match(m.read()[2],/đang nhấn/);
console.log('PASS motor flags, port change to bumper');
