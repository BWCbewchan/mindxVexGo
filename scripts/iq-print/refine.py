from convert import *
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_SOLID
from OCP.BRepAlgoAPI import BRepAlgoAPI_Fuse
for p in parts:
 id=p['id']
 if id not in sys.argv:continue
 r=STEPControl_Reader()
 r.ReadFile(p['source']);r.TransferRoots()
 exp=TopExp_Explorer(r.OneShape(),TopAbs_SOLID)
 solids=[]
 while exp.More():
  solids.append(exp.Current());exp.Next()
 if not solids:continue
 s=solids[0]
 for other in solids[1:]:
  op=BRepAlgoAPI_Fuse(s,other)
  if op.IsDone():s=op.Shape()
 BRepMesh_IncrementalMesh(s,.005,False,.1,False)
 w=StlAPI_Writer();w.ASCIIMode=False
 file=work/(id+'.stl')
 tmp=work/(id+'.test.stl')
 w.Write(s,str(tmp))
 a=trimesh.load(tmp)
 b=trimesh.load(file)
 a.merge_vertices(digits_vertex=5)
 a.update_faces(a.nondegenerate_faces())
 a.fill_holes()
 print(id,len(solids),a.is_volume,a.extents,b.extents,a.volume/b.volume,flush=True)
 if a.is_volume and np.allclose(a.extents,b.extents,atol=.04) and abs(a.volume/b.volume-1)<.01:a.export(file)
 tmp.unlink()
