"""Inventory original manuals without claiming extraction equals human review."""
from pathlib import Path
import hashlib,json,re,zipfile
import fitz
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'artifacts/build-manual-review';OUT.mkdir(parents=True,exist_ok=True)
folders={'ARMI':'05. [ROB - ARMI] Build','ARMA':'04. [ROB - ARMA] Build','ARMB':'04. [ROB - ARMB] Build','PREI':'04. [ROB - PREI] Build','PREA':'04. [ROB - PREA] Build','PREB':'05. [ROB - PREB] Build'}
prior=json.loads((OUT/'reading-ledger.json').read_text(encoding='utf-8')) if (OUT/'reading-ledger.json').exists() else {'files':[]}
old={f['sha256']:f for f in prior['files']};files=[];unique={}
for course,folder in folders.items():
 for path in sorted((Path('C:/Users/admin/Downloads')/folder).rglob('*')):
  if not path.is_file():continue
  digest=hashlib.sha256(path.read_bytes()).hexdigest();fid=course+'-'+digest[:10];dest=OUT/fid;dest.mkdir(exist_ok=True)
  row={'id':fid,'course':course,'name':path.name,'source':str(path),'sha256':digest,'pages':[],'status':'indexed_not_reviewed','notes':[]}
  if path.suffix.lower()=='.pdf':
   doc=fitz.open(path);row['page_count']=len(doc)
   for i,page in enumerate(doc):
    pix=page.get_pixmap(matrix=fitz.Matrix(1,1),alpha=False);h=hashlib.sha256(pix.samples).hexdigest()
    png=dest/f'{i+1:03}.png';pix.save(png)
    text=page.get_text();(dest/f'{i+1:03}.txt').write_text(text,encoding='utf-8')
    entry={'page':i+1,'image':str(png),'visual_hash':h,'text':text,'visual_reviewed':False,'step_reviewed':False,'notes':[]}
    if digest in old and i<len(old[digest]['pages']):
     previous=old[digest]['pages'][i]
     for key in ['visual_reviewed','step_reviewed','notes']:entry[key]=previous.get(key,entry[key])
    row['pages'].append(entry);unique.setdefault(h,[]).append((fid,i+1,str(png)))
  elif path.suffix.lower()=='.pptx':
   with zipfile.ZipFile(path) as z:
    slides=sorted(n for n in z.namelist() if re.match(r'ppt/slides/slide\d+\.xml$',n));row['page_count']=len(slides)
    row['notes']=['PPTX: XML indexed; visual rendering and step review pending.']
    for i,n in enumerate(slides):row['pages'].append({'page':i+1,'visual_reviewed':False,'step_reviewed':False,'notes':[]})
  else:row['notes']=['Unsupported format; pending inspection.']
  files.append(row);print(fid,row.get('page_count',0),path.name,flush=True)
ledger={'schema':1,'policy':'Extraction is not reading. Only inspected pages may be marked reviewed. CAD verification and physical testing are separate.','files':files}
(OUT/'reading-ledger.json').write_text(json.dumps(ledger,ensure_ascii=False,indent=2),encoding='utf-8')
representatives=[v[0] for v in unique.values()]
(OUT/'visual-groups.json').write_text(json.dumps(list(unique.values()),ensure_ascii=False,indent=2),encoding='utf-8')
for start in range(0,len(representatives),12):
 sheet=Image.new('RGB',(1800,1600),'#dddddd');draw=ImageDraw.Draw(sheet)
 for j,(fid,page,png) in enumerate(representatives[start:start+12]):
  x=(j%3)*600;y=(j//3)*400;im=Image.open(png);im.thumbnail((594,366));sheet.paste(im,(x+(600-im.width)//2,y+28));draw.text((x+5,y+5),f'{start+j+1}: {fid} p{page}',fill='black')
 sheet.save(OUT/f'contact-{start//12+1:03}.jpg')
print('FILES',len(files),'PAGES',sum(f.get('page_count',0) for f in files),'UNIQUE VISUAL PAGES',len(unique),flush=True)
