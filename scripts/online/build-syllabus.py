"""Build the Robotics Online syllabus workbook and the platform catalog from syllabus_data.py.

Usage: python scripts/online/build-syllabus.py <output.xlsx>
Writes app/online/catalog.json (courses replaced, boards kept) and the Excel workbook.
"""
import io, json, sys
from pathlib import Path
from PIL import Image as PILImage
from openpyxl import Workbook
from openpyxl.drawing.image import Image as XLImage
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

sys.path.insert(0, str(Path(__file__).parent))
import syllabus_data as S

repo = Path(__file__).resolve().parents[2]
out = Path(sys.argv[1])
catalog_file = repo / 'app/online/catalog.json'
catalog = json.loads(catalog_file.read_text(encoding='utf-8'))
boards = catalog['boards']
courses = {'Basic': S.BASIC, 'Advanced': S.ADVANCED, 'Intensive': S.INTENSIVE}
intros = {'Basic': S.BASIC_INTRO, 'Advanced': S.ADVANCED_INTRO, 'Intensive': S.INTENSIVE_INTRO}
for name, lessons in courses.items():
    assert len(lessons) == 14, name

# ---------- platform catalog ----------
def practice_href(target):
    return target if target.startswith('/') else f'/robolab?mission={target}'
catalog['courses'] = {name: [{
    'field': l['field'], 'title': l['title'],
    'content': '\n'.join('- ' + t for t in l['content']),
    'goal': '\n'.join('- ' + t for t in l['goal']),
    'code': l['code'], 'evidence': l['evidence'],
    'practice': [{'href': practice_href(t), 'label': lab} for t, lab in l['practice']],
} for l in lessons] for name, lessons in courses.items()}
catalog_file.write_text(json.dumps(catalog, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')

# ---------- workbook ----------
INK, TEAL, LIME, SOFT, LINE = '102B2B', '1F6B5E', 'C5F56A', 'EEF1E6', 'D5DCCF'
ACCENT = {'Basic': 'C5F56A', 'Advanced': '7FD3E8', 'Intensive': 'FFC56B'}
thin = Side(style='thin', color=LINE)
border = Border(left=thin, right=thin, top=thin, bottom=thin)
wrap = Alignment(wrap_text=True, vertical='top')
center = Alignment(wrap_text=True, vertical='center', horizontal='center')

def title(ws, text, sub, width, bg=INK):
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=width)
    c = ws.cell(1, 1, text); c.font = Font(bold=True, size=16, color='FFFFFFFF'); c.fill = fill(bg); c.alignment = Alignment(vertical='center', indent=1)
    ws.row_dimensions[1].height = 34
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=width)
    c = ws.cell(2, 1, sub); c.font = Font(size=11, color=INK); c.alignment = Alignment(wrap_text=True, vertical='center', indent=1)
    ws.row_dimensions[2].height = 48

def header(ws, row, labels, bg=TEAL):
    for i, label in enumerate(labels, 1):
        c = ws.cell(row, i, label); c.font = Font(bold=True, color='FFFFFFFF'); c.fill = fill(bg); c.alignment = center; c.border = border
    ws.row_dimensions[row].height = 26

def fill(hex6): return PatternFill('solid', start_color='FF' + hex6, end_color='FF' + hex6)

def bullets(items): return '\n'.join('• ' + t for t in items)

wb = Workbook()
ov = wb.active; ov.title = 'Tổng quan'
title(ov, S.COMMON['title'], S.COMMON['overview'], 4)
ov.column_dimensions['A'].width = 22
for col, w in zip('BCD', (18, 12, 70)): ov.column_dimensions[col].width = w
r = 4
header(ov, r, ['Cấp độ', 'Định hướng', 'Số buổi', 'Nội dung chính'])
for lv in S.COMMON['levels']:
    r += 1
    for i, v in enumerate(lv, 1):
        c = ov.cell(r, i, v); c.alignment = wrap; c.border = border
    ov.cell(r, 1).font = Font(bold=True); ov.cell(r, 1).fill = fill(ACCENT[lv[0]])
    ov.row_dimensions[r].height = 36
r += 2
header(ov, r, ['Thông tin chung', '', '', ''])
ov.merge_cells(start_row=r, start_column=2, end_row=r, end_column=4)
for k, v in S.COMMON['format']:
    r += 1
    ov.cell(r, 1, k).font = Font(bold=True)
    ov.merge_cells(start_row=r, start_column=2, end_row=r, end_column=4)
    ov.cell(r, 2, v).alignment = wrap
    for col in range(1, 5): ov.cell(r, col).border = border
    ov.cell(r, 1).alignment = wrap
    ov.row_dimensions[r].height = 34 if len(v) < 110 else 50
r += 2
header(ov, r, ['Thẻ trên nền tảng', '', '', ''])
ov.merge_cells(start_row=r, start_column=2, end_row=r, end_column=4)
for k, v in S.COMMON['tools']:
    r += 1
    ov.cell(r, 1, k).font = Font(bold=True)
    ov.merge_cells(start_row=r, start_column=2, end_row=r, end_column=4)
    ov.cell(r, 2, v).alignment = wrap
    for col in range(1, 5): ov.cell(r, col).border = border
    ov.row_dimensions[r].height = 34

# board thumbnails for the Playground column
thumbs = {}
for f in range(len(boards)):
    im = PILImage.open(repo / f'public/online-fields/{f}.webp').convert('RGB'); im.thumbnail((300, 146))
    buf = io.BytesIO(); im.save(buf, 'PNG'); thumbs[f] = buf.getvalue()

COLS = ['Buổi', 'Tên bài', 'Sân luyện', 'Nội dung buổi học (90 phút)', 'Mục tiêu buổi học', 'Lập trình', 'Luyện trên nền tảng', 'Minh chứng nộp']
WIDTHS = [8, 26, 24, 58, 42, 20, 26, 24]
for name, lessons in courses.items():
    ws = wb.create_sheet(name)
    title(ws, f'ROBOTICS ONLINE · {name}', intros[name], len(COLS), bg=INK)
    for i, w in enumerate(WIDTHS, 1): ws.column_dimensions[get_column_letter(i)].width = w
    header(ws, 4, COLS)
    ws.freeze_panes = 'C5'
    ws.print_title_rows = '4:4'
    ws.page_setup.orientation = 'landscape'; ws.page_setup.fitToWidth = 1; ws.page_setup.fitToHeight = 0; ws.sheet_properties.pageSetUpPr.fitToPage = True
    for n, l in enumerate(lessons, 1):
        row = 4 + n
        board = boards[l['field']]['name'] if l['field'] >= 0 else ''
        vals = [f'Buổi {n}', l['title'], board or ' · '.join(lab for _, lab in l['practice']), bullets(l['content']), bullets(l['goal']),
                '\n'.join(t.strip() for t in l['code'].split(';')), bullets(f'{lab}' for _, lab in l['practice']) + '\nThẻ: Bài học · Luyện' + (' · Chấm điểm' if l['field'] >= 0 else ''), l['evidence']]
        for i, v in enumerate(vals, 1):
            c = ws.cell(row, i, v); c.alignment = wrap; c.border = border
        ws.cell(row, 1).alignment = center; ws.cell(row, 1).font = Font(bold=True)
        ws.cell(row, 2).font = Font(bold=True, color=INK)
        if n % 2 == 0:
            for i in range(1, len(COLS) + 1): ws.cell(row, i).fill = fill('F8FAF4')
        lines = max(len(l['content']) * 2.2, len(l['goal']) * 2, 4)
        ws.row_dimensions[row].height = max(lines * 15, 118 if l['field'] >= 0 else 60)
        if l['field'] >= 0:
            img = XLImage(io.BytesIO(thumbs[l['field']])); img.width, img.height = 168, 81
            ws.add_image(img, f'C{row}')
            ws.cell(row, 3).alignment = Alignment(wrap_text=True, vertical='bottom')

# commands per platform (mirrors app/online/model.ts)
cmd = wb.create_sheet('Câu lệnh theo nền tảng')
model_ts = (repo / 'app/online/model.ts').read_text(encoding='utf-8')
import re
plats = []
for m in re.finditer(r"id: '(\w+)', name: '([^']+)', kit: '([^']+)', editor: '([^']+)', python: '([^']+)'.*?commands: \[(.*?)\n    \],", model_ts, re.S):
    rows = re.findall(r"concept: '([^']+)', block: '([^']+)', python: '([^']+)'", m.group(6))
    plats.append((m.group(2), m.group(3), m.group(4), m.group(5), rows))
assert len(plats) == 3, 'could not read platforms from model.ts'
title(cmd, 'CÂU LỆNH THEO NỀN TẢNG', 'Lớp chọn một nền tảng ở buổi 1. Bảng này giống bảng “Câu lệnh” trong từng buổi trên nền tảng; giáo viên đối chiếu với tài liệu chính hãng trước khi dạy.', 7)
cmd.column_dimensions['A'].width = 22
for i, w in enumerate([30, 34] * 3, 2): cmd.column_dimensions[get_column_letter(i)].width = w
labels = ['Khái niệm'] + [x for p in plats for x in (f'{p[0]} · khối', f'{p[0]} · Python')]
header(cmd, 4, labels)
for k, concept in enumerate(plats[0][4]):
    row = 5 + k
    cmd.cell(row, 1, concept[0]).font = Font(bold=True)
    for j, p in enumerate(plats):
        cmd.cell(row, 2 + j * 2, p[4][k][1]); cmd.cell(row, 3 + j * 2, p[4][k][2]).font = Font(name='Consolas', size=10)
    for col in range(1, 8): cmd.cell(row, col).alignment = wrap; cmd.cell(row, col).border = border
    cmd.row_dimensions[row].height = 32

# scoring per board
sc = wb.create_sheet('Chấm theo đề')
title(sc, 'CHẤM ĐIỂM THEO ĐỀ', 'Mỗi đội thi 3 lượt × 120 giây. Điểm tính theo trạng thái sân lúc kết thúc. Xếp hạng theo lượt cao nhất → lượt cao nhì → thời gian lượt cao nhất. Về bến chỉ tính khi đã có điểm nhiệm vụ khác; chạm robot mất điểm thưởng.', 4)
for col, w in zip('ABCD', (26, 24, 80, 10)): sc.column_dimensions[col].width = w
header(sc, 4, ['Sa bàn', 'Nhiệm vụ', 'Điều kiện ghi điểm', 'Tối đa'])
row = 4
for b in boards:
    for g in b['groups']:
        row += 1
        for i, v in enumerate([b['name'], g['label'], g['detail'], g['max']], 1):
            c = sc.cell(row, i, v); c.alignment = wrap; c.border = border
        sc.row_dimensions[row].height = 46
    row += 1
    sc.cell(row, 2, 'Tổng').font = Font(bold=True); sc.cell(row, 4, f'=SUM(D{row - len(b["groups"])}:D{row - 1})').font = Font(bold=True)
    sc.cell(row, 3, b['url']).hyperlink = b['url']; sc.cell(row, 3).font = Font(color=TEAL, underline='single')
    for col in range(1, 5): sc.cell(row, col).fill = fill(SOFT); sc.cell(row, col).border = border

# referee sheet
ph = wb.create_sheet('Phiếu lượt thi')
title(ph, 'PHIẾU LƯỢT THI (BẢN IN DỰ PHÒNG)', 'Dùng khi không chấm trực tiếp trên thẻ Chấm điểm của nền tảng. Điểm xếp hạng = lượt cao nhất của đội.', 12)
heads = ['Sa bàn', 'Đội', 'Lượt', 'Nhiệm vụ 1', 'Nhiệm vụ 2', 'Nhiệm vụ 3', 'Về bến', 'Thưởng', 'Tổng /200', 'Thời gian (s)', 'Ghi chú', 'Trọng tài']
for i, w in enumerate([24, 18, 7, 12, 12, 12, 10, 10, 11, 12, 28, 14], 1): ph.column_dimensions[get_column_letter(i)].width = w
header(ph, 4, heads)
row = 4
for b in boards:
    for run in (1, 2, 3):
        row += 1
        ph.cell(row, 1, b['name']); ph.cell(row, 3, run)
        ph.cell(row, 9, f'=IF(COUNT(D{row}:H{row})=5,SUM(D{row}:H{row}),"")')
        for col in range(1, 13): ph.cell(row, col).border = border; ph.cell(row, col).alignment = Alignment(vertical='center')

for sheet in wb.worksheets:
    sheet.page_setup.orientation = 'landscape'; sheet.page_setup.paperSize = sheet.PAPERSIZE_A4
    sheet.page_setup.fitToWidth = 1; sheet.page_setup.fitToHeight = 0; sheet.sheet_properties.pageSetUpPr.fitToPage = True
    sheet.page_margins.left = sheet.page_margins.right = 0.4
wb.save(out)

# openpyxl omits applyFill/applyFont/applyBorder; some Excel builds then ignore the fill. Add them.
import zipfile, re as _re, shutil, tempfile
fd, tmp_name = tempfile.mkstemp(suffix='.xlsx'); import os; os.close(fd); tmp = Path(tmp_name)
with zipfile.ZipFile(out) as zin, zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as zout:
    for item in zin.infolist():
        data = zin.read(item.filename)
        if item.filename == 'xl/styles.xml':
            xml = data.decode('utf-8')
            def flag(m):
                tag = m.group(0)
                for attr, key in (('applyFill', 'fillId'), ('applyFont', 'fontId'), ('applyBorder', 'borderId')):
                    if attr not in tag and _re.search(key + r'="[1-9]', tag):
                        tag = tag.replace('<xf ', f'<xf {attr}="1" ', 1)
                return tag
            xml = _re.sub(r'<xf [^>]*>', flag, xml)
            data = xml.encode('utf-8')
        zout.writestr(item, data)
shutil.copyfile(tmp, out); tmp.unlink()
print('saved', out, {k: len(v) for k, v in courses.items()})
