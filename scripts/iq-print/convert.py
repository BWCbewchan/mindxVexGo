import json,sys,os,shutil,re,traceback
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
from zipfile import ZipFile,ZIP_DEFLATED
import numpy as np,trimesh
from OCP.STEPControl import STEPControl_Reader
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.StlAPI import StlAPI_Writer
from OCP.IFSelect import IFSelect_RetDone
root=Path('public/assembly/iq')
out=Path.home()/'Downloads'/'VEX-IQ-Print-Catalog'
work=Path('artifacts/iq-print')
work.mkdir(parents=True,exist_ok=True)
parts=json.loads((root/'cad-manifest.json').read_text(encoding='utf8'))['parts']
kit=json.loads((root.parent/'kits/vexiq-228-7755.json').read_text(encoding='utf8'))['items']
def convert(p):
 id=p['id']
 try:
  dest=work/(id+'.stl')
  if dest.exists() and not sys.argv[1:]:return
  src=Path(p['source'])
  if not src.is_file():src=Path.home()/'Downloads'/p['sourceFile']
  if not src.is_file():return
  r=STEPControl_Reader()
  assert r.ReadFile(str(src))==IFSelect_RetDone
  r.TransferRoots()
  s=r.OneShape()
  BRepMesh_IncrementalMesh(s,.012,False,.15,False)
  w=StlAPI_Writer()
  w.ASCIIMode=False
  assert w.Write(s,str(dest))
 except Exception:
  print(id,traceback.format_exc(),flush=True)
if __name__=='__main__':
 with ProcessPoolExecutor(4) as pool:
  list(pool.map(convert,[p for p in sorted(parts,key=lambda p:-kit.get(p['id'],0)) if not sys.argv[1:] or p['id'] in sys.argv]))
