"""Check reference assets remain traceable, readable and in the correct units."""
import argparse,hashlib,json,struct
from pathlib import Path
from PIL import Image
import numpy as np

def main():
    p=argparse.ArgumentParser();p.add_argument('--root',required=True);a=p.parse_args();root=Path(a.root)
    records=json.loads((root/'manifest.json').read_text(encoding='utf-8'))
    inv=json.loads((root/'inventory.json').read_text(encoding='utf-8'))
    assert len(records)==len(inv)==75
    views=0;worst=0
    for r in records:
        assert r['status']=='ok'
        assert hashlib.sha256(Path(r['source']).read_bytes()).hexdigest()==r['sha256']
        for v in r['views']:
            im=Image.open(root/r['relative_directory']/f'{v}.png')
            assert im.mode=='RGBA' and im.size==(1400,1400)
            bb=im.getchannel('A').getbbox();assert bb and im.getchannel('A').getextrema()[0]==0
            if not v.startswith('detail'):assert bb[0]>0 and bb[1]>0 and bb[2]<1400 and bb[3]<1400,(r['id'],v,bb)
            views+=1
        b=(root/r['relative_directory']/'model.glb').read_bytes()
        assert struct.unpack('<4sII',b[:12])==(b'glTF',2,len(b))
        size,kind=struct.unpack('<II',b[12:20]);assert kind==0x4E4F534A
        gl=json.loads(b[20:20+size]);points=[]
        def walk(index,parent):
            n=gl['nodes'][index]
            if 'matrix' in n:local=np.array(n['matrix']).reshape((4,4),order='F')
            else:
                local=np.eye(4);local[:3,3]=n.get('translation',[0,0,0])
                x,y,z,w=n.get('rotation',[0,0,0,1])
                rot=np.array([[1-2*y*y-2*z*z,2*x*y-2*z*w,2*x*z+2*y*w],
                              [2*x*y+2*z*w,1-2*x*x-2*z*z,2*y*z-2*x*w],
                              [2*x*z-2*y*w,2*y*z+2*x*w,1-2*x*x-2*y*y]])
                local[:3,:3]=rot@np.diag(n.get('scale',[1,1,1]))
            world=parent@local
            if 'mesh' in n:
                for prim in gl['meshes'][n['mesh']]['primitives']:
                    acc=gl['accessors'][prim['attributes']['POSITION']]
                    lo=acc['min'];hi=acc['max']
                    for x in (lo[0],hi[0]):
                        for y in (lo[1],hi[1]):
                            for z in (lo[2],hi[2]):points.append((world@np.array([x,y,z,1]))[:3])
            for ch in n.get('children',[]):walk(ch,world)
        for n in gl['scenes'][gl.get('scene',0)]['nodes']:walk(n,np.eye(4))
        dims=np.ptp(np.array(points),axis=0)
        cad=r['bounds_cad_units'];expected=np.array([cad[1]-cad[0],cad[5]-cad[4],cad[3]-cad[2]])*0.001
        error=float(np.max(np.abs(dims-expected)));worst=max(worst,error)
        assert error<0.003,(r['id'],dims,expected,error)
    result={'parts':len(records),'transparent_views':views,'valid_glbs':len(records),'max_glb_bounds_error_m':worst,'source_hashes':'unchanged','status':'passed'}
    (root/'audit.json').write_text(json.dumps(result,indent=2),encoding='utf-8');print(result)

if __name__=='__main__':main()
