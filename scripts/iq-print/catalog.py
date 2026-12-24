from pathlib import Path
from zipfile import ZipFile
import json,shutil,sys,collections
out=Path.home()/'Downloads'/'VEX-IQ-Print-Catalog'
work=Path('artifacts/iq-print')
web=Path('public/iq-print')
data=sorted([json.loads(f.read_text()) for f in work.glob('*.json')],key=lambda p:(not p['qty'],p['group'],p['name']))
expected=json.loads(Path('public/assembly/iq/cad-manifest.json').read_text(encoding='utf8'))['parts']
print('parts',len(data),'kit',sum(bool(p['qty']) for p in data),'solid',sum(p['solid'] for p in data),'single',sum(p['solid'] and p['bodies']==1 for p in data),collections.Counter(p['evidence'] for p in data))
print('check',[p['id'] for p in data if not p['solid']])
if '--audit' in sys.argv:
 assert {p['id'] for p in data}=={p['id'] for p in expected}
 for p in data:
  id=p['id']
  for ext in ['.3mf','.stl']:
   file=web/(id+ext)
   assert (out/p['path']/file.name).read_bytes()==file.read_bytes(),id
  assert (out/p['path']/'preview.png').exists()
  assert file.stat().st_size==84+50*p['faces'],id
  with ZipFile(web/(id+'.3mf')) as z:
   xml=z.read('3D/3dmodel.model')
   assert xml.count(b'<triangle ')==p['faces'] and b'unit="millimeter"' in xml and all(c.encode() in xml for c in p['colors']),id
 print('Audit OK')
html=Path('scripts/iq-print/template.html').read_text(encoding='utf-8-sig').replace('__CATALOG__',json.dumps(data,ensure_ascii=False).replace('</','<\\/'))
for target in (web,out):
 if target!=web:shutil.copyfile(web/'viewer.js',target/'viewer.js')
 shutil.copyfile('public/mindx-logo-color-mark.png',target/'logo.png')
 (target/'index.html').write_text(html,encoding='utf8')
