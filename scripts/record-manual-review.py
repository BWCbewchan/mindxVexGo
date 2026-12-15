"""Record only contact sheets actually inspected in the conversation."""
import json,sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'artifacts/build-manual-review'
start,end=int(sys.argv[1]),int(sys.argv[2]);note=sys.argv[3]
p=root/'reading-ledger.json';d=json.loads(p.read_text(encoding='utf-8'));groups=json.loads((root/'visual-groups.json').read_text(encoding='utf-8'))
hashes={d['files'][0]['sha256']} if False else set()
reviewed={tuple(item[:2]) for group in groups[(start-1)*12:end*12] for item in group}
for f in d['files']:
 for page in f['pages']:
  if (f['id'],page['page']) in reviewed:
   page['visual_reviewed']=True;page['step_reviewed']=True
   page['review_method']='Sequential visual inspection of rendered pages; geometry dimensions not certified.'
   page['notes']=[note];page['cad_verified']=False
 if f['pages'] and all(page['step_reviewed'] for page in f['pages']):f['status']='steps_read_cad_pending'
 elif any(page['step_reviewed'] for page in f['pages']):f['status']='partially_read'
d.setdefault('review_batches',[]).append({'contact_sheets':[start,end],'note':note})
p.write_text(json.dumps(d,ensure_ascii=False,indent=2),encoding='utf-8')
print(sum(p['step_reviewed'] for f in d['files'] for p in f['pages']),'/',sum(len(f['pages']) for f in d['files']))
