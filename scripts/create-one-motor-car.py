from pathlib import Path
import json
root=Path(__file__).resolve().parents[1]
parts=[]
def add(sku,label,pos,rot=(0,0,0)):
    parts.append(dict(id=f'car-{len(parts)+1}',sku=sku,label=label,position=pos,rotation=list(rot)))
for side in (-1,1):
    add('228-2500-025',f'Chassis rail {side}',[12.7,31.75,side*19.05],[90,0,0])
for x in (-44.45,69.85):
    add('228-2500-124','Shared axle' if x<0 else 'Passive axle',[x,31.75,0],[90,0,0])
    for side in (-1,1):
        add('228-2500-1383' if x<0 else '228-2500-1384','Driven wheel' if x<0 else 'Free wheel',[x,31.75,side*28.575],[side*90,0,0])
        add('228-2500-143','Axial collar',[x,31.75,side*47.5])
add('269-6690-000','Motor · flange outside rail / fixation pending',[19.05,31.75,52.961])
add('228-2500-2221','Motor shaft · engagement unresolved',[19.05,31.75,6.35],[-90,0,0])
for x in (-44.45,19.05):
    add('228-2500-2181','Green transmission gear',[x,31.75,6.35],[90,0,0])
add('228-2500-2191','Round-bore intermediate gear · identity review',[-12.7,31.75,6.35],[90,0,0])
add('228-2500-043','Electronics deck · support review',[12.7,57.15,0])
add('269-6686-000','Battery · holder unresolved',[12.7,60.2,0],[90,0,-90])
add('269-6685-000','Brain · holder unresolved',[12.7,91.875,0],[90,0,0])
project=dict(version=1,title='One Motor Car · CAD layout / NOT BUILD APPROVED',parts=parts,steps=[dict(title='Complete layout · attachment review pending',note='Original CAD layout: one motor, Brain and battery; shared driven axle. Gear supports, motor shaft seating, electronics retention and chassis bracing are unresolved. Do not use as physical build instructions.',parts=parts,camera=dict(position=[.32,.22,.32],target=[.0127,.055,0]))])
out=root/'artifacts/one-motor-car/One Motor Car.assembly.json'
out.write_text(json.dumps(project,ensure_ascii=False,indent=2),encoding='utf-8')
print(out)
