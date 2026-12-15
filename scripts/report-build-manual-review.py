"""Publish the evidence ledger after manual visual review (never auto-read PDFs)."""
import json
from collections import Counter
from pathlib import Path

root = Path(__file__).resolve().parents[1]
out = root / 'artifacts/build-manual-review'
path = out / 'reading-ledger.json'
data = json.loads(path.read_text(encoding='utf-8'))
for file in data['files']:
    if file['source'].endswith('ArmI Line .pptx'):
        for page in file['pages']:
            page.update(visual_reviewed=True, step_reviewed=True, cad_verified=False,
                        image=str(out / 'pptx-render' / f"Slide{page['page']}.PNG"),
                        review_method='PowerPoint read-only PNG export inspected visually.',
                        notes=['Colored line field artwork; no assembly steps present.'])
        file['content_type'] = 'field_artwork'
        file['status'] = 'read_no_assembly_steps'
assert len(data['files']) == 65
assert all(p['visual_reviewed'] and p['step_reviewed'] for f in data['files'] for p in f['pages'])
data['summary'] = {'files':65, 'pages_or_slides':3490, 'reviewed':3490,
                   'cad_verified':0, 'physically_tested':0,
                   'method':'Sequential contact-sheet visual review; identical rendered pages share review evidence. No dimensions certified.'}
path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
lines = ['# Kết quả đọc tài liệu lắp ráp VEX GO', '',
         'Đã kiểm tra toàn bộ 6 thư mục: **65 file, 3.490 trang/slide**. 64 PDF và 1 PowerPoint.',
         'Đã xem hình từng trang theo thứ tự trên 218 bảng ảnh; trang có hình trùng hoàn toàn dùng chung bằng chứng đọc. PowerPoint đã xuất ảnh và xem cả hai slide.',
         'Đọc hướng dẫn không đồng nghĩa xác minh tọa độ CAD hoặc thử mô hình thật. Các trạng thái đó vẫn chưa được xác nhận.', '',
         '## Những kết quả cần áp dụng cho assembly', '',
         '- Tách khớp cố định thân motor khỏi khớp truyền động vuông. Không dùng lỗ gắn đinh làm đầu truyền động.',
         '- Trục phải có gối đỡ, khoảng trống quay và chặn dọc trục; bánh xe và bánh răng cần đúng tâm, đúng mặt và đúng thứ tự spacer/collar.',
         '- Cụm tay quay, chân liên kết, càng nâng và bàn xoay phải có khớp chuyển động riêng, không gộp toàn bộ thành khối cứng.',
         '- Gợi ý đinh theo mặt lỗ, chiều lắp và số lớp xuyên qua; không suy tọa độ chính xác từ phối cảnh PDF.',
         '- Có cấu hình Battery → Switch → Motor không dùng Brain (Ed, Motorized Super Car, Motorized Arm). Lập trình và cảm biến cần cấu hình Brain phù hợp.',
         '- Code Super Car ghi rõ hai bộ kit; không coi mọi bài mẫu là phù hợp một bộ kit.',
         '- Xuất hướng dẫn cần giữ thứ tự cụm con, chi tiết mới, hướng cắm, góc xoay, mặt đúng/sai và bước đi dây. Kiểm tra phụ thuộc trước khi đổi thứ tự bước.',
         '- Eye và LED Bumper là hai thiết bị riêng; vị trí gá và cổng kết nối phải kiểm tra riêng.', '',
         '## Vấn đề trong nguồn', '',
         '- Một số bài dùng lại cùng tài liệu; sổ vẫn giữ từng đường dẫn và hash để truy vết.',
         '- ArmI Line .pptx là hai hình đường màu, không phải bài lắp. PREI buổi 14 cũng là hình sa bàn.',
         '- Tài liệu xe rác có tiêu đề bên trong “XE BUÝT TỰ VẬN HÀNH”: cần đối chiếu nội dung, không phân loại chỉ theo tên.', '',
         '## Sổ từng file', '', '| Khóa | File | Trang/slide | Đã xem |', '|---|---|---:|---:|']
for f in data['files']:
    lines.append(f"| {f['course']} | {f['name']} | {len(f['pages'])} | {sum(p['visual_reviewed'] for p in f['pages'])} |")
lines += ['', '## Nhật ký nhận xét có dẫn nguồn', '']
for i,batch in enumerate(data['review_batches'],1):
    a,b = batch['contact_sheets']
    lines += [f"### Lượt {i}: bảng ảnh {a}–{b}", batch['note'], '']
lines += ['Mỗi trang trong reading-ledger.json có đường dẫn ảnh, nhận xét, phương pháp đọc và trạng thái CAD. visual-groups.json ánh xạ bảng ảnh tới file/trang gốc.']
(out / 'reading-report.md').write_text('\n'.join(lines), encoding='utf-8')
patterns=[]
for batch in data['review_batches']:
    a,b=batch['contact_sheets']
    groups=json.loads((out/'visual-groups.json').read_text(encoding='utf-8'))[(a-1)*12:b*12]
    patterns.append({'observation':batch['note'],'sources':[{'file_id':x[0],'page':x[1]} for g in groups for x in g], 'cad_verified':False})
(out/'mechanical-patterns.json').write_text(json.dumps(patterns,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(data['summary']))
