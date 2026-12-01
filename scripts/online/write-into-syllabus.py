"""Write the rewritten syllabus (syllabus_data.py) into the existing [ROB - ONL] Syllabus 2025.xlsx,
keeping that workbook's own fonts, colours and borders.

Usage: python scripts/online/write-into-syllabus.py "<path to [ROB - ONL] Syllabus 2025.xlsx>"
"""
import io, json, re, sys, zipfile, shutil, tempfile, os
from copy import copy
from pathlib import Path
from PIL import Image as PILImage
import openpyxl
from openpyxl.drawing.image import Image as XLImage

sys.path.insert(0, str(Path(__file__).parent))
import syllabus_data as S

repo = Path(__file__).resolve().parents[2]
path = Path(sys.argv[1])
wb = openpyxl.load_workbook(path)
boards = json.loads((repo / 'app/online/catalog.json').read_text(encoding='utf-8'))['boards']
practice = {e['id']: e for e in json.loads((repo / 'public/robolab/practice.json').read_text(encoding='utf-8'))}

def clone(src, dst):
    dst.font, dst.fill, dst.border, dst.alignment, dst.number_format = copy(src.font), copy(src.fill), copy(src.border), copy(src.alignment), src.number_format

def png(file, box):
    im = PILImage.open(file).convert('RGB'); im.thumbnail(box)
    buf = io.BytesIO(); im.save(buf, 'PNG'); buf.seek(0)
    return buf, im.size

def bullets(items): return '\n'.join('- ' + t for t in items)

# ---------------- course sheets ----------------
SHEETS = {'ROB ONL': ('Basic', S.BASIC, 'ROBOTICS ONLINE · BASIC – KHÁM PHÁ ROBOT TRÊN NỀN TẢNG MINDX', S.BASIC_INTRO),
          'Advanced': ('Advanced', S.ADVANCED, 'ROBOTICS ONLINE · ADVANCED – ROBOT BẢO VỆ MÔI TRƯỜNG VÀ SẢN XUẤT QUÊ HƯƠNG', S.ADVANCED_INTRO),
          'Intensive': ('Intensive', S.INTENSIVE, 'ROBOTICS ONLINE · INTENSIVE – ROBOT LOGISTICS VÀ NÔNG NGHIỆP TỰ HÀNH', S.INTENSIVE_INTRO)}
HEAD = ['Buổi', 'Tên bài', 'Playground', 'Nội dung buổi học', 'Mục tiêu buổi học', 'Programming', 'Luyện trên nền tảng', 'Minh chứng nộp']
for sheet, (course, lessons, title, intro) in SHEETS.items():
    ws = wb[sheet]
    style = {k: copy(ws[k]._style) for k in ('A1', 'A3', 'A5', 'A6', 'B6', 'C6', 'D6', 'E6', 'F6')}
    tmpl = {k: ws[k] for k in ('A1', 'A3', 'A5', 'A6', 'B6', 'C6', 'D6', 'E6', 'F6')}
    saved = {k: (copy(c.font), copy(c.fill), copy(c.border), copy(c.alignment)) for k, c in tmpl.items()}
    for rng in list(ws.merged_cells.ranges):
        ws.unmerge_cells(str(rng))
    ws._images = []
    for row in ws.iter_rows(min_row=1, max_row=max(ws.max_row, 20)):
        for c in row: c.value = None
    def put(cell, value, key):
        c = ws[cell]; c.value = value
        f, fi, b, a = saved[key]; c.font, c.fill, c.border, c.alignment = copy(f), copy(fi), copy(b), copy(a)
        return c
    put('A1', title, 'A1'); ws.merge_cells('A1:H1')
    put('A3', intro + '\nHọc viên chọn nền tảng LEGO (SPIKE Prime/EV3), VEX GO hoặc VEX IQ ở buổi 1; robot trên sân 3D và bảng câu lệnh đổi theo lựa chọn.', 'A3'); ws.merge_cells('A3:H3')
    for i, h in enumerate(HEAD):
        put(f'{chr(65 + i)}5', h, 'A5')
    for n, l in enumerate(lessons, 1):
        r = 5 + n
        board = boards[l['field']]['name'] if l['field'] >= 0 else ''
        labels = [lab for _, lab in l['practice']]
        put(f'A{r}', f'Buổi {n}', 'A6')
        put(f'B{r}', l['title'], 'B6')
        put(f'C{r}', board or labels[0], 'C6')
        put(f'D{r}', bullets(l['content']), 'D6')
        put(f'E{r}', bullets(l['goal']), 'E6')
        put(f'F{r}', '\n'.join(t.strip() for t in l['code'].split(';')), 'F6')
        tabs = 'Thẻ Bài học · Luyện trên sa bàn' + (' · Chấm điểm' if l['field'] >= 0 else '')
        put(f'G{r}', bullets(labels) + '\n' + tabs, 'F6')
        put(f'H{r}', l['evidence'], 'F6')
        ws[f'C{r}'].alignment = copy(ws[f'C{r}'].alignment); ws[f'C{r}'].alignment = openpyxl.styles.Alignment(horizontal='center', vertical='bottom', wrap_text=True)
        from openpyxl.styles import Alignment as _A
        for col in 'ABFGH':
            ws[f'{col}{r}'].alignment = _A(horizontal='center' if col in 'AB' else 'left', vertical='center' if col in 'AB' else 'top', wrap_text=True, text_rotation=0)
        ws.row_dimensions[r].height = 165
        # Playground picture: board preview, or the practice map for Basic
        target = l['practice'][0][0]
        shot = Path(__file__).parent / 'basic-shots' / f'{target}.jpg'
        img_file = repo / f'public/online-fields/{l["field"]}.webp' if l['field'] >= 0 else shot if shot.exists() else (
            repo / 'public/robolab/gears' / practice[target]['image'] if target in practice and practice[target].get('image') else None)
        if img_file and img_file.exists():
            buf, (w, h) = png(img_file, (420, 300))
            img = XLImage(buf); scale = min(210 / w, 135 / h); img.width, img.height = round(w * scale), round(h * scale)
            ws.add_image(img, f'C{r}')
    for k in range(6 + len(lessons), 21):
        ws.row_dimensions[k].height = None
    ws.column_dimensions['C'].width = 32.1
    ws.column_dimensions['G'].width = 30
    ws.column_dimensions['H'].width = 26
    ws.freeze_panes = 'C6'
    ws.print_title_rows = '5:5'
    ws.print_area = f'A1:H{5 + len(lessons)}'

# ---------------- overview sheets ----------------
PLATFORM = 'Nền tảng mindX Robotics Online (trình duyệt Chrome/Edge, không cần cài đặt): thẻ Bài học, sân luyện 3D có vật lý (RoboLab), sân 2D cho máy yếu, thẻ Chấm điểm 3 lượt × 120 giây. Lập trình bằng khối lệnh hoặc Python trên nền tảng LEGO SPIKE Prime/EV3, VEX GO hoặc VEX IQ do lớp chọn.'
METHOD = ('- Dạy học theo dự án, mỗi buổi 90 phút: Khởi động 10’ → Đọc sân/mẫu 15’ → Thực hành 45’ → Chấm & so sánh 15’ → Tổng kết 5’.\n'
          '- Học viên tick mục tiêu ngay trên nền tảng và nộp minh chứng ghi ở cột “Minh chứng nộp”.\n'
          '- Đánh giá: mục tiêu từng buổi 40% · phiếu chấm/nhật ký luyện tập 30% · bài cuối khóa 30%; hoàn thành khi đạt từ 70% mục tiêu.')
OVERVIEW = {
    'Tổng quan': {
        'A1': 'ROBOTICS ONLINE · BASIC',
        'Tổng quan': '- Khóa học Robotics Online giúp học sinh yêu thích robot học lập trình hoàn toàn trực tuyến trên nền tảng mindX Robotics Online, không cần bộ kit.\n- Học sinh chọn một nền tảng lập trình quen thuộc ngoài đời thật: LEGO, VEX GO hoặc VEX IQ; robot ảo trên sân 3D giống robot của nền tảng đó.\n- Qua 14 buổi, học sinh phát triển tư duy logic, sáng tạo và giải quyết vấn đề qua các thử thách: vẽ hình, giữ hướng, dò đường, mê cung, cứu hỏa và sumo.',
        'Nội dung': '1) Chuyển động và vòng lặp\n- Lập trình robot đi thẳng, rẽ, quay theo độ; dùng vòng lặp và hàm để vẽ đa giác, hoa văn.\n2) Cảm biến\n- Gyro giữ hướng; cảm biến màu dừng ở vạch, dò line một và hai cảm biến, vạch đứt, ngã rẽ; cảm biến khoảng cách tránh vật cản.\n3) Thuật toán và dự án\n- Thuật toán bám tường thoát mê cung; chia nhiệm vụ thành chặng trong bài cứu hỏa; chiến thuật sumo.\n4) Làm quen thi đấu\n- Chạy lượt 2 phút đầu tiên trên sa bàn Biển Xanh Phú Quốc và chấm bằng phiếu trọng tài.',
        'Mục tiêu': '1) Kiến thức\n- Hiểu sự kiện, tuần tự, vòng lặp, điều kiện, biến và hàm có tham số.\n- Biết công dụng của gyro, cảm biến màu, cảm biến khoảng cách và tay nam châm.\n2) Kỹ năng\n- Lập trình robot tự hành hoàn thành 10 sân luyện 3D: đi thẳng, vòng vuông, hướng ngẫu nhiên, dò line, ngã rẽ, vật cản, mê cung, cứu hỏa, sumo.\n- Đo, ghi số liệu và chỉnh chương trình dựa trên kết quả chạy.\n3) Thái độ\n- Kiên trì gỡ lỗi, ghi nhật ký lỗi và chủ động tối ưu chương trình.\n4) Sản phẩm\n- Bộ minh chứng 14 buổi trên nền tảng và một lượt thi có phiếu chấm.',
        'Thông tin chung': '- Học phần: Basic (Nền tảng).\n- 14 buổi, mỗi buổi 90 phút.\n- 6–8 học sinh/lớp, làm việc cá nhân hoặc theo cặp.\n- Học sinh vào lớp qua đường link nền tảng mindX Robotics Online; tiến độ lưu theo từng học sinh.',
        'Thời lượng': '14 buổi học - 1 buổi/1 tuần - 90 phút/1 buổi',
        'Hình thức': 'Online qua video call, học viên dùng máy tính có chuột và tai nghe có mic',
        'Công nghệ': PLATFORM,
        'Phương pháp giảng dạy': METHOD,
        'Đầu vào': '- Độ tuổi: từ 7 tuổi.\n- Kỹ năng sử dụng máy tính cơ bản (chuột, bàn phím, trình duyệt).\n- Không cần biết lập trình trước.',
        'Đầu ra': '1) Tiêu chuẩn CSTA\n- Nhận biết chức năng và ứng dụng của gyro, cảm biến màu, cảm biến khoảng cách trong robotics.\n- Sử dụng câu lệnh điều kiện, vòng lặp, biến, hàm và thuật toán để giải bài toán.\n- Sắp xếp câu lệnh logic để robot làm nhiệm vụ đúng thứ tự.\n2) Tư duy máy tính\n- Xác định vấn đề, chia nhỏ thành chặng và kiểm thử từng phần.\n3) Nhận thức Toán học\n- Đo lường quãng đường, góc, thời gian; góc ngoài của đa giác đều (360° ÷ số cạnh); so sánh số liệu.\n4) Định hướng\n- Sẵn sàng học Advanced (Tiểu học) hoặc Intensive (THCS) với bộ đề thi đấu.',
    },
    'Tổng quan Advanced': {
        'A1': 'ROBOTICS ONLINE · ADVANCED',
        'Tổng quan': 'Robot bảo vệ môi trường và sản xuất quê hương. Học viên luyện trên ba sa bàn thi đấu bảng Tiểu học ngay trên sân 3D của nền tảng: đọc đề, luyện từng nhiệm vụ, ghép tuyến tự hành và chọn chiến thuật bằng điểm thực tế.',
        'Nội dung': 'Buổi 1–4 · Biển Xanh Phú Quốc: phân loại rác theo màu, thả phao, cứu rùa, về bến.\nBuổi 5–8 · Đầm Sen Quê Em: hái và phân loại sen, thả cá giống, đưa thuyền về bến, so hai chiến thuật.\nBuổi 9–12 · Đồng Muối Quê Hương: gom muối, dẫn nước vào ruộng, mang nón cho diêm dân, đấu thử chấm chéo.\nBuổi 13–14 · Chung kết: khóa bản thi, thi 3 lượt × 120 giây, phân tích sau trận.',
        'Mục tiêu': '- Đọc điều kiện chấm theo trạng thái cuối (trọn ô / một phần / sai ô) và quy tắc về bến, thưởng.\n- Thiết kế tuyến tự hành trong giới hạn 120 giây, dùng hàm có tham số và bộ đếm giờ.\n- So sánh chiến thuật bằng phiếu chấm và dùng dữ liệu lượt chạy để cải tiến.',
        'Thông tin chung': 'Học phần: Advanced (bộ đề Tiểu học)\n14 buổi × 90 phút • 6–8 học viên/lớp.\nMỗi sa bàn tối đa 200 điểm/lượt; xếp hạng theo lượt cao nhất.',
        'Thời lượng': '14 tuần • 1 buổi/tuần • 90 phút/buổi',
        'Hình thức': 'Online • học viên luyện trên sân 3D của nền tảng, giáo viên chấm bằng thẻ Chấm điểm và xuất bảng xếp hạng.',
        'Công nghệ': PLATFORM,
        'Phương pháp giảng dạy': METHOD,
        'Đầu vào': 'Hoàn thành Basic: dùng được vòng lặp, điều kiện, cảm biến màu và hàm.',
        'Đầu ra': 'Hoàn thành ba lượt chung kết trên sân Đồng Muối Quê Hương; nộp chương trình thi, phiếu điểm từng nhiệm vụ và giải thích một quyết định chiến thuật dựa trên kết quả chạy.',
    },
    'Tổng quan Intensive': {
        'A1': 'ROBOTICS ONLINE · INTENSIVE',
        'Tổng quan': 'Robot logistics và nông nghiệp tự hành. Ba sa bàn bảng THCS với nhiều vật, sai màu không có điểm. Học viên làm việc theo đội 2 người, dùng máy trạng thái, log và dữ liệu để ra quyết định chiến thuật; Python mở cho học viên muốn chuyển từ khối lệnh.',
        'Nội dung': 'Buổi 1–4 · Mùa Nước Nổi Miền Tây: thu trái cây theo màu, đắp đê bao, gom lúa, lượt liên tục đầu tiên.\nBuổi 5–8 · Cảng Biển Thông Minh: container 60 mm theo màu, xuất hàng, chắn dầu tràn, so điểm trung bình hai chiến thuật.\nBuổi 9–12 · Mùa Cà Phê Tây Nguyên: phân loại quả, kiểm thử bố trí thay đổi, chở bao, tưới nước, chương trình phục hồi lỗi.\nBuổi 13–14 · Chung kết: luyện trọng tài, khóa bản thi, thi 3 lượt, phân tích sau trận.',
        'Mục tiêu': '- Thiết kế máy trạng thái và log để phát hiện lỗi nhận màu, sai đích.\n- Lập ngân sách thời gian 120 giây, viết nhánh dự phòng và điều kiện chuyển chiến thuật.\n- Ra quyết định bằng điểm trung bình và độ ổn định qua nhiều lượt.',
        'Thông tin chung': 'Học phần: Intensive (bộ đề THCS)\n14 buổi × 90 phút • 6–8 học viên/lớp, đội 2 người.\nMỗi sa bàn tối đa 200 điểm/lượt; xếp hạng theo lượt cao nhất.',
        'Thời lượng': '14 tuần • 1 buổi/tuần • 90 phút/buổi',
        'Hình thức': 'Online • đội luyện trên sân 3D của nền tảng, đổi vai lập trình – trọng tài, nộp phiếu và log trên nền tảng.',
        'Công nghệ': PLATFORM,
        'Phương pháp giảng dạy': METHOD,
        'Đầu vào': 'Hoàn thành Advanced, hoặc học sinh THCS đã biết lập trình khối và chạy được một lượt tự hành có chấm điểm.',
        'Đầu ra': 'Hoàn thành ba lượt chung kết trên sân Mùa Cà Phê Tây Nguyên; bàn giao chương trình thi, phiếu điểm từng nhiệm vụ, log và giải thích một quyết định ảnh hưởng thứ hạng.',
    },
}
for sheet, data in OVERVIEW.items():
    ws = wb[sheet]
    ws['A1'].value = data['A1']
    for r in range(3, 13):
        key = ws[f'A{r}'].value
        if key in data: ws[f'B{r}'].value = data[key]

# ---------------- competition sheet ----------------
tc = wb['Thi đấu']
tc['B4'].value = 'Trên nền tảng mindX, mỗi sa bàn có sân 3D đúng kích thước 2362 × 1143 mm, vật thể theo luật (kích thước, màu, số lượng) và đồng hồ 2:00 tự dừng robot. Trọng tài chấm bằng thẻ Chấm điểm: tự áp quy tắc về bến, thưởng và xếp hạng, xuất CSV.'
tc['C4'].value = 'Trước giải, giáo viên chạy thử một lượt trên từng sân 3D, kiểm tra vật đứng yên đúng ô và robot đúng nền tảng của lớp. Với tình huống vật chạm mép, chấm theo ảnh cuối lượt.'

# ---------------- commands sheet ----------------
model_ts = (repo / 'app/online/model.ts').read_text(encoding='utf-8')
plats = []
for m in re.finditer(r"id: '(\w+)', name: '([^']+)', kit: '([^']+)', editor: '([^']+)', python: '([^']+)'.*?commands: \[(.*?)\n    \],", model_ts, re.S):
    plats.append((m.group(2), re.findall(r"concept: '([^']+)', block: '([^']+)', python: '([^']+)'", m.group(6))))
assert len(plats) == 3
if 'Câu lệnh theo nền tảng' in wb.sheetnames: del wb['Câu lệnh theo nền tảng']
cmd = wb.create_sheet('Câu lệnh theo nền tảng', index=wb.sheetnames.index('Tổng quan') + 1)
ref_head, ref_body = wb['ROB ONL']['A5'], wb['ROB ONL']['D6']
cmd['A1'] = 'CÂU LỆNH THEO NỀN TẢNG'; clone(wb['ROB ONL']['A1'], cmd['A1']); cmd.merge_cells('A1:G1'); cmd.row_dimensions[1].height = 33
cmd['A2'] = 'Lớp chọn một nền tảng ở buổi 1. Bảng này giống bảng “Câu lệnh” trong từng buổi trên nền tảng; giáo viên đối chiếu tài liệu chính hãng trước khi dạy.'
clone(wb['ROB ONL']['A3'], cmd['A2']); cmd.merge_cells('A2:G2'); cmd.row_dimensions[2].height = 36
heads = ['Khái niệm'] + [x for name, _ in plats for x in (f'{name} · khối lệnh', f'{name} · Python')]
for i, h in enumerate(heads):
    c = cmd.cell(4, i + 1, h); clone(ref_head, c)
cmd.row_dimensions[4].height = 28
for k in range(len(plats[0][1])):
    r = 5 + k
    c = cmd.cell(r, 1, plats[0][1][k][0]); clone(wb['ROB ONL']['B6'], c)
    for j, (_, rows) in enumerate(plats):
        for off, val in ((0, rows[k][1]), (1, rows[k][2])):
            c = cmd.cell(r, 2 + j * 2 + off, val); clone(ref_body, c)
            if off: c.font = openpyxl.styles.Font(name='Consolas', size=11)
    cmd.row_dimensions[r].height = 40
cmd.column_dimensions['A'].width = 24
for col in 'BCDEFG': cmd.column_dimensions[col].width = 34

for sheet in wb.worksheets:
    sheet.page_setup.orientation = 'landscape'; sheet.page_setup.fitToWidth = 1; sheet.page_setup.fitToHeight = 0
    sheet.sheet_properties.pageSetUpPr.fitToPage = True
wb.save(path)

# openpyxl drops applyFill/applyFont/applyBorder; some Excel builds then ignore fills. Restore them.
fd, tmp_name = tempfile.mkstemp(suffix='.xlsx'); os.close(fd); tmp = Path(tmp_name)
with zipfile.ZipFile(path) as zin, zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as zout:
    for item in zin.infolist():
        data = zin.read(item.filename)
        if item.filename == 'xl/styles.xml':
            def flag(m):
                tag = m.group(0)
                for attr, key in (('applyFill', 'fillId'), ('applyFont', 'fontId'), ('applyBorder', 'borderId'), ('applyAlignment', '<alignment')):
                    if attr not in tag and re.search(key + r'="[1-9]', tag):
                        tag = tag.replace('<xf ', f'<xf {attr}="1" ', 1)
                return tag
            data = re.sub(r'<xf [^>]*>', flag, data.decode('utf-8')).encode('utf-8')
        zout.writestr(item, data)
shutil.copyfile(tmp, path); tmp.unlink()
print('updated', path, wb.sheetnames)
