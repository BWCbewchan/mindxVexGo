"""Illustrated mechanism proposal; deliberately not a certified CAD assembly."""
from pathlib import Path
import sys
root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root/'artifacts/vexgo-cad-reference/runtime'))
from PIL import Image, ImageDraw, ImageFont
out = root/'artifacts/one-motor-car'
out.mkdir(exist_ok=True)
im = Image.new('RGB', (1600, 1000), '#f3f6f8')
d = ImageDraw.Draw(im)
def font(n): return ImageFont.truetype('C:/Windows/Fonts/arial.ttf', n)
def text(p,s,n=24,c='#213347'): d.text(p,s,font=font(n),fill=c)
text((65,42),'ONE MOTOR / ONE CONNECTED VEHICLE',38)
text((65,96),'Mechanism proposal • not a dimensioned assembly or physical test result',23,'#65758a')
d.rounded_rectangle((65,150,1030,910),30,fill='white')
text((100,180),'TOP VIEW',22,'#65758a')
# Chassis and wheels: schematic only, no implied CAD fit.
d.rounded_rectangle((340,270,750,790),24,fill='#e3e9ef',outline='#5a6d81',width=5)
for y in (345,700):
    for x in (275,760): d.rounded_rectangle((x,y-55,x+65,y+55),16,fill='#394657')
    d.line((285,y,815,y),fill='#9cabb8',width=12)
text((400,230),'FRONT / free wheels',22)
text((382,818),'REAR / shared driven axle',22)
# Brain and battery share the chassis, proposed mount positions.
d.rounded_rectangle((410,300,680,415),14,fill='#d4dce5',outline='#62748a',width=3)
text((492,332),'BRAIN',28)
d.rounded_rectangle((460,445,635,525),14,fill='#c0cbd6',outline='#62748a',width=3)
text((490,468),'BATTERY',25)
d.rounded_rectangle((570,560,700,632),10,fill='#cdd7e1',outline='#62748a',width=3)
text((586,582),'MOTOR',23)
# Transmission drawn off to the left, connected to the driven axle.
for y,r,c in [(580,28,'#58ac68'),(640,40,'#ee94b5'),(700,28,'#58ac68')]:
    d.ellipse((360-r,y-r,360+r,y+r),fill=c,outline='#455b70',width=3)
    d.ellipse((354,y-6,366,y+6),fill='white',outline='#455b70',width=2)
d.line((388,580,570,580),fill='#73869a',width=7)
text((110,560),'16T input',22)
text((110,626),'24T free idler',22)
text((110,689),'16T output',22)
text((430,739),'Ratio 1:1 • same direction',20)
for x in (320,735):
    d.rectangle((x,680,x+15,720),fill='#dc5d58')
text((1075,170),'WHY THIS LAYOUT',27)
items=[('1 MOTOR','Drives both rear wheels through one axle.'),('BRAIN + BATTERY','Mounted on the same chassis; no loose stands.'),('4 WHEELS','Front pair rolls freely; rear pair is keyed.'),('RETAINERS','Both shaft ends need real collars and clearance.'),('MOTION','Forward / reverse. No independent steering.')]
for i,(title,body) in enumerate(items):
    y=230+i*110
    text((1075,y),title,22,'#17627b')
    # wrap intentionally for printable review.
    words=body.split(); lines=['']
    for w in words:
        if len(lines[-1])+len(w)>37: lines.append('')
        lines[-1]+=(' ' if lines[-1] else '')+w
    for j,line in enumerate(lines): text((1075,y+34+j*28),line,21)
text((1075,808),'NEXT GATE',22,'#9b5a18')
text((1075,845),'Mounts, axial stack and swept',21)
text((1075,875),'clearance must be solved in CAD.',21)
text((65,945),'Original concept diagram • gear behavior checked against VEX documentation • not build instructions',20,'#65758a')
im.save(out/'one-motor-car-plan.png')
print(out/'one-motor-car-plan.png')
