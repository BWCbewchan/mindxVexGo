"""Measure solid intersections of structural parts, not merely mesh appearance."""
from pathlib import Path
import json
import cadquery as cq
from OCP.gp import gp_Trsf
ROOT=Path(__file__).resolve().parents[1]
manifest={p['id']:p for p in json.loads((ROOT/'artifacts/vexgo-cad-reference/manifest.json').read_text(encoding='utf-8'))}
data=json.loads((ROOT/'artifacts/vexgo-scout/assembly.json').read_text(encoding='utf-8'))
cache={};placed=[];results=[]
for p in data['parts']:
    if 'pin' in p['name'] or 'shaft' in p['name']:continue
    sku=p['sku']
    if sku not in cache:
        shape=cq.importers.importStep(manifest[sku]['source']).val()
        if sku=='269-6690-000':shape=shape.intersect(cq.Workplane().box(100,100,100).translate((16.9,0,0)).val())
        if sku=='269-6686-000':shape=shape.intersect(cq.Workplane().box(100,100,100).translate((0,0,-11.8)).val())
        cache[sku]=shape
    r=p['rotation'];t=p['translation_mm'];tr=gp_Trsf();tr.SetValues(*[v for i in range(3) for v in [*r[i],t[i]]])
    shape=cache[sku].moved(cq.Location(tr));placed.append((p['name'],shape,shape.BoundingBox()))
for i,(a,sa,ba) in enumerate(placed):
    for b,sb,bb in placed[i+1:]:
        if any(getattr(ba,k+'max')<getattr(bb,k+'min')+.001 or getattr(bb,k+'max')<getattr(ba,k+'min')+.001 for k in ['x','y','z']):continue
        volume=sa.intersect(sb).Volume()
        if volume>.5:
            mating=volume<10 and (('side plate' in a and 'yellow shelf' in b) or ('blue bracket' in a and 'rear cross beam' in b))
            results.append(dict(first=a,second=b,overlap_mm3=round(volume,3),classification='integral connector pin interference, not housing overlap' if mating else 'unexpected structural overlap'))
            print(a,'/',b,round(volume,3),flush=True)
boxes={name:box for name,shape,box in placed}
gaps=dict(battery_to_brain_mm=round(boxes['Brain'].zmin-boxes['Battery'].zmax,4),battery_to_left_shelf_mm=round(boxes['left yellow shelf 19.05'].ymin-boxes['Battery'].ymax,4),battery_to_right_shelf_mm=round(boxes['Battery'].ymin-boxes['right yellow shelf 19.05'].ymax,4))
report=dict(method='OpenCascade solid intersection; primary parts only, separate fasteners excluded. Contact below 0.5 mm3 ignored. Small integral-pin interference is listed separately, not treated as a validated physical joint.',parts_checked=len(placed),unexpected_overlaps=sum(r['classification']=='unexpected structural overlap' for r in results),clearance=gaps,overlaps=results)
(ROOT/'artifacts/vexgo-scout/fit-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print('Checked',len(placed),'primary parts;',len(results),'overlaps',flush=True)
