import sys
from pathlib import Path
sys.path.insert(0,str(Path('artifacts/vexgo-cad-reference/runtime').resolve()))
import cadquery as cq
from OCP.BRepAdaptor import BRepAdaptor_Surface
from OCP.GeomAbs import GeomAbs_Plane
file=next(Path('C:/Users/admin/Downloads/VEX-IQ-All-Parts-2024-11-08').glob('2x Pitch Shaft (*'))
shape=cq.importers.importStep(str(file)).val()
for f in shape.Faces():
 if BRepAdaptor_Surface(f.wrapped).GetType()!=GeomAbs_Plane:continue
 print('FACE',tuple(round(v,3) for v in f.Center().toTuple()),tuple(round(v,3) for v in f.normalAt().toTuple()),round(f.Area(),3),[(e.geomType(),round(e.Length(),3)) for e in f.outerWire().Edges()],flush=True)
