from convert import *
from scipy.spatial import cKDTree
from PIL import Image
web=Path('public/iq-print')
web.mkdir(exist_ok=True)
groups={'shaft':'Trục','pin':'Chốt và trụ','gear':'Truyền động','electronic':'Điện tử','motor':'Điện tử','wheel':'Bánh xe','retainer':'Vòng chặn','body':'Thanh và tấm','accessory':'Phụ kiện'}
def rgb(v):
 return '#%02x%02x%02x'%tuple(v[:3])
def build(p):
 id=p['id']
 try:
  record=work/(id+'.json')
  if record.exists() and not sys.argv[1:]:return
  folder=root/'parts'/id
  src=work/(id+'.stl')
  raw=src.exists()
  if not raw and not (id.startswith('iq-') or id=='228-2536'):return
  group=groups[p['kind']]
  name=p['name']
  if re.search('connector',name,re.I) and 'pin' not in name.lower():group='Khớp nối'
  elif re.search('tire|wheel|hub',name,re.I):group='Bánh xe'
  elif re.search('sprocket|chain|pulley|gear',name,re.I):group='Truyền động'
  elif re.search('standoff| pin',name,re.I):group='Chốt và trụ'
  elif re.search('beam|plate',name,re.I):group='Thanh và tấm'
  path=out/group/(re.sub(r'[<>:"/\\|?*]','-',name)+' ('+id+')')
  path.mkdir(parents=True,exist_ok=True)
  a=trimesh.load(src) if raw else trimesh.load(folder/'model.glb',force='mesh')
  if not raw:
   ext=np.array(p['bounds']['max'])-p['bounds']['min']
   a.apply_scale(np.median(ext/a.extents))
  if not a.is_volume:a.update_faces(a.nondegenerate_faces(height=1e-7))
  a.remove_unreferenced_vertices()
  if not a.is_winding_consistent or a.volume<0:a.fix_normals()
  app=p['appearance'] or {}
  color=app.get('color')
  evidence=app.get('evidence','preview')
  if not color:
   im=Image.open(folder/'preview.png').convert('RGBA')
   bg=im.getpixel((0,0))
   color=rgb(max((cnt,c) for cnt,c in im.getcolors(1000000) if c!=bg and c[3]>200)[1])
  colors=[color]
  idx=None
  if app.get('regions') or app.get('preserveOriginal') or not app:
   scene=trimesh.load(folder/'model.glb')
   pts=[]; labels=[]; palette=[]
   for g in scene.dump():
    mat=getattr(g.visual,'material',None)
    rgba=getattr(mat,'baseColorFactor',None)
    key=str(g.metadata)
    c=next((x['color'] for x in app.get('regions',[]) if x['match'] in key),None)
    if not c and (not app or app.get('preserveOriginal')) and rgba is not None:c=rgb(np.rint(255*np.where(rgba/255<=.0031308,12.92*rgba/255,1.055*(rgba/255)**(1/2.4)-.055)).clip(0,255).astype(int))
    if id.startswith('iq-'):
     node=g.metadata.get('node')
     while node:
      if 'tire' in node:c='#25282a';break
      node=scene.graph.transforms.parents.get(node)
    c=c or color
    if c not in palette:palette.append(c)
    pts.append(g.triangles_center)
    labels.extend([palette.index(c)]*len(g.faces))
   if len(palette)>1:
    points=np.vstack(pts)
    if raw:points=points[:,[0,2,1]]*[1,-1,1]
    points*=np.median(a.extents/np.maximum(np.ptp(points,axis=0),1e-6))
    points+=a.bounds.mean(0)-(points.max(0)+points.min(0))/2
    idx=np.asarray(labels)[cKDTree(points).query(a.triangles_center)[1]]
    colors=palette
    if not app:evidence='CAD'
   elif palette and not app and rgba is not None:colors=palette;evidence='CAD'
  a.apply_translation(-a.bounds[0])
  file=web/(id+'.stl')
  a.export(file)
  b=trimesh.load(file)
  assert np.allclose(a.extents,b.extents,atol=.0001)
  q=web/(id+'.3mf')
  bases=''.join(f'<base name="{c}" displaycolor="{c}"/>' for c in colors)
  verts=''.join('<vertex x="%.9g" y="%.9g" z="%.9g"/>'%tuple(v) for v in b.vertices)
  faces=''.join('<triangle v1="%d" v2="%d" v3="%d"'%tuple(f)+(f' pid="1" p1="{idx[i]}"' if idx is not None else '')+'/>' for i,f in enumerate(b.faces))
  with ZipFile(q,'w',ZIP_DEFLATED,compresslevel=4) as z:
   z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>')
   z.writestr('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>')
   z.writestr('3D/3dmodel.model',f'<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><basematerials id="1">{bases}</basematerials><object id="2" type="model" pid="1" pindex="0"><mesh><vertices>{verts}</vertices><triangles>{faces}</triangles></mesh></object></resources><build><item objectid="2"/></build></model>')
  for f in [file,q,folder/'preview.png']:shutil.copyfile(f,path/f.name)
  step=Path(p['source']) if not p['source'].startswith('http') else Path.home()/'Downloads'/p['sourceFile']
  if step.is_file():shutil.copyfile(step,path/(id+'.step'))
  record.write_text(json.dumps(dict(id=id,name=name,group=group,qty=kit.get(id,0),colors=colors,evidence=evidence,source='STEP' if raw else 'GLB',size=b.extents.round(3).tolist(),solid=bool(b.is_volume),bodies=int(b.body_count),faces=len(b.faces),path=str(path.relative_to(out).as_posix()))))
 except Exception:print(id,traceback.format_exc(),flush=True)
if __name__=='__main__':
 data=json.loads(Path('artifacts/iq-colors.json').read_text(encoding='utf8'))
 with ProcessPoolExecutor(3) as pool:list(pool.map(build,[p for p in data if not sys.argv[1:] or p['id'] in sys.argv]))
