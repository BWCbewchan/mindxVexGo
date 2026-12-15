"""Create an offline, searchable image catalog and portable reference ZIP."""
from pathlib import Path
import argparse, json, html, zipfile
from PIL import Image, ImageDraw

def main():
    ap=argparse.ArgumentParser(); ap.add_argument('--root',required=True); args=ap.parse_args()
    root=Path(args.root).resolve(); records=[]
    for group in ('electronics','mechanical'):
        rows=json.loads((root/group/'manifest.json').read_text(encoding='utf-8'))
        for row in rows:
            if row['status']!='ok': raise ValueError(f'Failed part: {row["id"]}')
            row['category']=group
            row['relative_directory']=f'{group}/{row["id"]}'
            records.append(row)
    (root/'manifest.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf-8')
    data=json.dumps(records,ensure_ascii=False).replace('</','<\\/')
    doc='''<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>VEX GO · CAD reference library</title><style>
*{box-sizing:border-box}body{margin:0;background:#eff4f1;color:#193a33;font:16px system-ui,sans-serif}header{padding:28px 5%;background:#173e36;color:white}h1{margin:0 0 10px;font-size:28px}header p{max-width:980px;line-height:1.6;margin:0}.filters{display:flex;gap:12px;flex-wrap:wrap;padding:18px 5%;position:sticky;top:0;background:#eff4f1;z-index:1}input,select,button{font:inherit;border:1px solid #bdccc3;border-radius:9px;padding:10px;background:white}input{flex:1;min-width:220px}main{padding:0 5% 40px;display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:20px}.part{background:white;border:1px solid #d8e1db;border-radius:16px;overflow:hidden}.part img{width:100%;aspect-ratio:1;object-fit:contain;background:repeating-conic-gradient(#f7faf8 0% 25%,white 0% 50%) 0/24px 24px}.info{padding:16px}h2{font-size:20px;margin:0 0 4px}.sku{color:#5a6d66;font-size:14px}.views{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}.views button{font-size:12px;padding:6px 9px;cursor:pointer}.views button[aria-pressed=true]{background:#173e36;color:white}a{color:#196846}small{display:block;line-height:1.5;margin:10px 0}#count{align-self:center}footer{padding:24px 5%;line-height:1.6;background:white}
</style><header><h1>VEX GO — Thư viện hình chuẩn từ CAD</h1><p>Ảnh dựng trực tiếp từ STEP do bạn cung cấp. Dùng để đối chiếu hình học khi soạn slide và gen ảnh. Màu CAD cần kiểm tra với ảnh sản phẩm; các góc nhìn đặt theo trục CAD. Đây là linh kiện rời, chưa phải mô hình robot lắp hoàn chỉnh.</p></header>
<div class="filters"><input id="search" type="search" aria-label="Tìm linh kiện" placeholder="Tìm Brain, Motor, Eye hoặc mã linh kiện…"><select id="category" aria-label="Nhóm linh kiện"><option value="all">Tất cả linh kiện</option><option value="electronics">Thiết bị điện tử</option><option value="mechanical">Cơ khí theo mã STEP</option></select><span id="count" role="status"></span></div><main id="parts"></main>
<footer>CAD: VEX Robotics · <a href="https://www.vexrobotics.com/parts/269-6911">Danh mục chính thức</a> · <a href="guide.md">Cách dùng với gen ảnh</a><br>Chưa xác nhận tên thương mại của các mã cơ khí. Không suy ra chức năng hoặc robot đã lắp từ một linh kiện rời.</footer>
<script>const records=DATA; const main=document.querySelector('#parts');
function render(){const q=document.querySelector('#search').value.toLowerCase(),cat=document.querySelector('#category').value;main.replaceChildren();const rows=records.filter(r=>(cat==='all'||r.category===cat)&&(r.name+' '+r.id).toLowerCase().includes(q));document.querySelector('#count').textContent=rows.length+' / '+records.length+' linh kiện';for(const r of rows){const article=document.createElement('article');article.className='part';const img=document.createElement('img');img.src=r.relative_directory+'/'+(r.category==='electronics'?'detail-opposite':'iso')+'.png';img.alt=r.name+' — render từ CAD';img.loading='lazy';article.append(img);const info=document.createElement('div');info.className='info';const title=document.createElement('h2');title.textContent=r.name;info.append(title);const sku=document.createElement('div');sku.className='sku';sku.textContent=r.id;info.append(sku);const buttons=document.createElement('div');buttons.className='views';for(const v of r.views){const b=document.createElement('button');b.type='button';b.textContent=v;b.setAttribute('aria-pressed',String(img.src.endsWith('/'+v+'.png')));b.onclick=()=>{img.src=r.relative_directory+'/'+v+'.png';for(const other of buttons.children)other.setAttribute('aria-pressed',String(other===b));};buttons.append(b);}info.append(buttons);const note=document.createElement('small');note.textContent='PNG nền trong suốt · góc trực giao · giữ hình học CAD';info.append(note);const link=document.createElement('a');link.href=r.relative_directory+'/reference-sheet.png';link.textContent='Mở bảng nhiều góc ↗';link.target='_blank';link.rel='noopener';info.append(link);const model=document.createElement('a');model.href=r.relative_directory+'/model.glb';model.textContent=' · Tải mô hình GLB';model.setAttribute('download','');info.append(model);article.append(info);main.append(article);}}
document.querySelector('#search').oninput=render;document.querySelector('#category').onchange=render;render();</script></html>'''.replace('DATA',data)
    (root/'catalog.html').write_text(doc,encoding='utf-8')
    electronics=[r for r in records if r['category']=='electronics']
    sheet=Image.new('RGB',(1600,1200),'white');draw=ImageDraw.Draw(sheet)
    for i,r in enumerate(electronics):
        x=(i%4)*400;y=(i//4)*600
        im=Image.open(root/r['relative_directory']/'detail-opposite.png')
        im.thumbnail((390,490)); sheet.paste(im,(x,y),im)
        draw.text((x+18,y+500),r['name']+' | '+r['id'],fill='black')
    sheet.save(root/'electronics-overview.png')
    with zipfile.ZipFile(root/'VEXGO-CAD-References.zip','w',zipfile.ZIP_DEFLATED) as z:
        for folder in ('electronics','mechanical'):
            for file in sorted((root/folder).rglob('*')):
                if file.is_file(): z.write(file,file.relative_to(root).as_posix())
        for name in ('catalog.html','manifest.json','glb-manifest.json','inventory.json','guide.md','electronics-overview.png'):
            z.write(root/name,name)
    print(f'Packaged {len(records)} parts, {sum(len(r["views"]) for r in records)} views')

if __name__=='__main__':main()
