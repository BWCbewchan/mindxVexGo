"""Render housing-focused views from exported GLB, preserving CAD materials."""
import argparse,json,importlib.util
from pathlib import Path

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--root',required=True);a=ap.parse_args()
    import numpy as np
    import pyvista as pv
    spec=importlib.util.spec_from_file_location('builder',Path(__file__).with_name('build-vexgo-cad-reference.py'))
    builder=importlib.util.module_from_spec(spec);spec.loader.exec_module(builder)
    root=Path(a.root);mp=root/'electronics/manifest.json';records=json.loads(mp.read_text(encoding='utf-8'))
    def gltf(v):return np.array((v[0],v[2],-v[1]))*0.001
    for r in records:
        gen=builder.cad_faces(Path(r['source']),r);next(gen);gen.close()
        b=r['housing_focus_bounds'];center=gltf([(b[0]+b[1])/2,(b[2]+b[3])/2,(b[4]+b[5])/2]);span=max(b[1]-b[0],b[3]-b[2],b[5]-b[4])*0.001
        dest=root/'electronics'/r['id'];plot=pv.Plotter(off_screen=True,window_size=(1400,1400))
        plot.set_background('white');plot.import_gltf(dest/'model.glb',set_camera=False)
        actors=plot.renderer.GetActors();actors.InitTraversal()
        for _ in range(actors.GetNumberOfItems()):
            actor=actors.GetNextActor();prop=actor.GetProperty()
            linear=prop.GetColor()
            srgb=tuple(12.92*c if c<=0.0031308 else 1.055*c**(1/2.4)-0.055 for c in linear)
            prop.SetInterpolationToPhong();prop.SetColor(srgb)
            prop.SetAmbient(0.45);prop.SetDiffuse(0.55);prop.SetSpecular(0.18)
        plot.camera.parallel_projection=True;plot.show(auto_close=False,interactive=False)
        for label,v in [('detail',(1,-1,1)),('detail-opposite',(-1,1,1))]:
            d=gltf(v);d/=np.linalg.norm(d)
            plot.camera_position=[(center+d*span*5).tolist(),center.tolist(),(0,1,0)]
            plot.camera.parallel_scale=span;plot.renderer.ResetCameraClippingRange();plot.render()
            plot.screenshot(str(dest/f'{label}.png'),transparent_background=True)
        plot.close();print('Detail',r['id'],flush=True)
    mp.write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf-8')

if __name__=='__main__':main()
