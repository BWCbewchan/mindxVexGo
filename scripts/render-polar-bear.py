from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'artifacts/vexgo-cad-reference/runtime'))
import json
import numpy as np
import trimesh
from PIL import Image, ImageDraw
root=Path(__file__).resolve().parents[1]
project_path=root/(sys.argv[1] if len(sys.argv)>1 else 'artifacts/assembly-scout/Polar Bear.assembly.json')
output_name=sys.argv[2] if len(sys.argv)>2 else 'polar-bear'
project=json.loads(project_path.read_text(encoding='utf-8'))
scene=trimesh.Scene()
for part in project['parts']:
    source=trimesh.load(root/'public/assembly/parts'/part['sku']/'model.glb',force='scene')
    x,y,z=np.deg2rad(part['rotation'])
    rx=np.array([[1,0,0],[0,np.cos(x),-np.sin(x)],[0,np.sin(x),np.cos(x)]])
    ry=np.array([[np.cos(y),0,np.sin(y)],[0,1,0],[-np.sin(y),0,np.cos(y)]])
    rz=np.array([[np.cos(z),-np.sin(z),0],[np.sin(z),np.cos(z),0],[0,0,1]])
    pose=np.eye(4);pose[:3,:3]=rx@ry@rz;pose[:3,3]=np.array(part['position'])/1000
    for node in source.graph.nodes_geometry:
        m,key=source.graph[node];mesh=source.geometry[key].copy();mesh.apply_transform(pose@m)
        color=np.array(getattr(mesh.visual.material,'baseColorFactor',[180,180,180,255]),dtype=np.uint8)
        mesh.visual=trimesh.visual.ColorVisuals(mesh,vertex_colors=np.tile(color,(len(mesh.vertices),1)))
        scene.add_geometry(mesh)
scene.export(root/f'artifacts/assembly-scout/{output_name}.glb')
image=Image.new('RGB',(1400,1000),'#eef2f1');draw=ImageDraw.Draw(image)
eye=np.array([.38,.26,.4]);target=np.array([.01,.09,0]);forward=(target-eye);forward/=np.linalg.norm(forward)
right=np.cross(forward,[0,1,0]);right/=np.linalg.norm(right);up=np.cross(right,forward)
basis=np.array([right,up,forward]);polygons=[]
light=np.array([.4,.8,.4]);light/=np.linalg.norm(light)
for mesh in scene.geometry.values():
    vertices=(mesh.vertices-target)@basis.T;points=vertices[:,:2]*3000;points[:,0]+=700;points[:,1]=500-points[:,1]
    normals=mesh.face_normals;shade=.4+.6*np.maximum(normals@light,0)
    linear=mesh.visual.vertex_colors[mesh.faces[:,0],:3]/255
    rgb=np.where(linear<=.0031308,12.92*linear,1.055*linear**(1/2.4)-.055)
    colors=np.clip(rgb*shade[:,None]*255,0,255).astype(np.uint8)
    for face,color in zip(mesh.faces,colors):
        polygons.append((float(vertices[face,2].mean()),points[face],tuple(int(c) for c in color)))
for _,points,color in sorted(polygons,key=lambda p:p[0],reverse=True):draw.polygon([tuple(p) for p in points],fill=color)
image.save(root/f'artifacts/assembly-scout/{output_name}.png')
print('Original CAD rendering saved.')
