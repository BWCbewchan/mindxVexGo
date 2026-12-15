"""Build the original mindX Scout concept from supplied VEX GO CAD meshes."""
from pathlib import Path
import json, base64
import numpy as np
import trimesh

ROOT=Path(__file__).resolve().parents[1]
LIB=ROOT/'artifacts/vexgo-cad-reference'
OUT=ROOT/'artifacts/vexgo-scout'; OUT.mkdir(parents=True,exist_ok=True)
C=np.array([[1,0,0],[0,0,1],[0,-1,0]],float)
def rx(a):
    a=np.deg2rad(a); return np.array([[1,0,0],[0,np.cos(a),-np.sin(a)],[0,np.sin(a),np.cos(a)]])
def rz(a):
    a=np.deg2rad(a); return np.array([[np.cos(a),-np.sin(a),0],[np.sin(a),np.cos(a),0],[0,0,1]])
scene=trimesh.Scene(); inventory=[]; cache={}
def add(sku,name,xyz,R=np.eye(3),group='mechanical'):
    if sku not in cache:
        source=trimesh.load(LIB/group/sku/'model.glb',force='scene')
        pieces=[]
        for node in source.graph.nodes_geometry:
            matrix,key=source.graph[node]; mesh=source.geometry[key].copy(); mesh.apply_transform(matrix)
            cad=mesh.vertices@C*1000
            # Original rigid cable geometry is excluded from this assembly study.
            if sku in ['269-6690-000','269-6686-000']:
                # Housing min-X is -32.75 mm, NOT -12.65 mm. The latter
                # clipped 38 genuine CAD faces and opened the motor shell.
                mask=(cad[:,0]>=-33.1) if sku=='269-6690-000' else (cad[:,2]<=38.2)
                mesh.update_faces(np.all(mask[mesh.faces],axis=1)); mesh.remove_unreferenced_vertices()
                if not len(mesh.faces): continue
            color=np.array(getattr(mesh.visual.material,'baseColorFactor',[180,180,180,255]),dtype=np.uint8)
            mesh.visual=trimesh.visual.ColorVisuals(mesh,vertex_colors=np.tile(color,(len(mesh.vertices),1)))
            pieces.append(mesh)
        merged=trimesh.util.concatenate(pieces)
        cache[sku]=merged
    T=np.eye(4);T[:3,:3]=C@R@C.T;T[:3,3]=C@np.array(xyz)*.001
    scene.add_geometry(cache[sku],node_name=name,geom_name=sku,transform=T)
    inventory.append(dict(name=name,sku=sku,translation_mm=xyz,rotation=R.round(8).tolist()))

for side in [-1,1]:
    tag='left' if side==1 else 'right'
    add('228-2500-043',f'{tag} side plate',[0,side*53.85,38.1],rx(90))
    add('269-6690-000',f'{tag} motor',[31.75,side*19.174,31.75],np.eye(3) if side==1 else rx(180),'electronics')
    wheelR=rx(-90*side)
    add('228-2500-1383',f'{tag} driven wheel',[31.75,side*60.075,31.75],wheelR)
    add('228-2500-1384',f'{tag} free wheel',[-31.75,side*59.95,31.75],wheelR)
    # 143 has its bore along CAD Y (154 used CAD Z); preserve the inner seating face.
    add('228-2500-143',f'{tag} shaft collar',[31.75,side*68.4,31.75],wheelR@rx(90))
    add('228-2500-2234',f'{tag} drive shaft',[31.75,side*48.8,31.75],rx(90*side))
    add('228-2500-2260',f'{tag} free wheel pin',[-31.75,side*56.9,31.75],wheelR)
    # Two inward shelves; the front shelf is one hole pitch lower.
    yr=rx(-90) if side==1 else np.array([[-1,0,0],[0,0,-1],[0,-1,0]])
    for anchor,z in [(19.05,57.15),(-6.35,57.15)]:
        x=anchor if side==1 else anchor-12.7
        add('228-2500-2295',f'{tag} yellow shelf {anchor}',[x,side*50.8,z],yr)
    br=rx(180) if side==1 else np.diag([-1,1,-1])
    add('228-2500-2296',f'{tag} blue bracket',[-38.1+side*6.35,side*44.45,31.75],br)
    for x in [-44.45,-31.75]:
        for z in [44.45,57.15]:
            add('228-2500-2260',f'{tag} bracket pin {x} {z}',[x,side*50.8,z],wheelR)
    for x in [12.7,38.1]:
        for z in [25.4,38.1]:
            add('228-2500-2260',f'{tag} motor pin {x} {z}',[x,side*50.8,z],wheelR)
add('228-2500-023','rear cross beam',[-38.1,0,28.7],rz(90))
add('228-2500-007','front cross beam',[-19.05,0,41.4],rz(90))
brainR=np.array([[0,0,1],[1,0,0],[0,1,0]])
add('269-6686-000','Battery',[0,0,44.45],brainR,'electronics')
add('269-6685-000','Brain',[0,0,76.225],brainR,'electronics')
for y in [-31.75,31.75]:
    for x in [-19.05,19.05]:
        add('228-2500-2260',f'Brain mount pin {x} {y}',[x,y,63.65])
assert all(abs(np.linalg.det(np.array(p['rotation']))-1)<1e-6 for p in inventory)
blob=scene.export(file_type='glb');(OUT/'mindx-scout.glb').write_bytes(blob)
(OUT/'assembly.json').write_text(json.dumps(dict(title='mindX Scout — original four-wheel rover concept',design='Original concept, not an official VEX build. Exact part surfaces imported from the supplied CAD kit; placements are authored for this concept.',source=str(LIB/'manifest.json'),status='Primary structural intersections checked separately in fit-audit.json. Fastener fit, front guard fastening and cable routing are not physically validated.',hidden_geometry='Straight source motor and battery cables omitted from derived presentation meshes only. Original CAD library unchanged.',parts=inventory),ensure_ascii=False,indent=2),encoding='utf-8')
(OUT/'model-base64.txt').write_text(base64.b64encode(blob).decode(),encoding='utf-8')
print(f'Exported {len(inventory)} instances, {len(cache)} original CAD parts; GLB {len(blob):,} bytes')
