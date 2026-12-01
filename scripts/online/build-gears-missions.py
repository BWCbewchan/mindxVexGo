"""Build GearsBot (RoboLab) mission worlds for the six Robotics Online fields.

Input:  public/online-fields/{0..5}.json + .webp  (field in millimetres, 2362 x 1143)
Output: public/robolab/gears/worlds/missions/mindX/mindx-online-{i}.json
        public/robolab/gears/textures/maps/mindX/mindx-online-{i}.webp
        entries appended (idempotently) to public/robolab/practice.json
Gears units are centimetres, origin at mat centre, +y towards the top edge.
"""
import json, shutil
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
fields = repo / 'public/online-fields'
gears = repo / 'public/robolab/gears'
worlds = gears / 'worlds/missions/mindX'
maps = gears / 'textures/maps/mindX'
worlds.mkdir(parents=True, exist_ok=True)
maps.mkdir(parents=True, exist_ok=True)

def part(x, y, z, size, color, physics="fixed", magnetic=False):
    return {
        "type": "box", "position": [x, y, z], "rotationMode": "degrees", "rotation": [0, 0, 0],
        "animationMode": "none", "animationKeys": [], "size": size, "modelURL": "", "modelScale": 10,
        "modelAnimation": "None", "color": color, "imageType": "repeat", "imageURL": "", "uScale": 1, "vScale": 1,
        "physicsOptions": physics, "magnetic": magnetic, "laserDetection": None,
        "ultrasonicDetection": None, "receiveShadows": False, "castShadows": True, "isPickable": True,
    }

# Mission objects per board, in the same order as blocks in public/online-fields/{i}.json.
# (kind, width, length, height in mm, colour) - sizes and colours from the six rule documents.
R, Y, G, B = '#D7332F', '#F2C230', '#2E9B55', '#2F6FD0'
BROWN, ORANGE, PINK, WHITE = '#8A5A34', '#F07F2E', '#EE7FB0', '#F4F3EC'
SPECS = [
    [('cube', 40, 40, 40, B), ('cube', 40, 40, 40, Y), ('cube', 40, 40, 40, B), ('cube', 40, 40, 40, Y),
     ('buoy', 50, 50, 50, R), ('buoy', 50, 50, 50, R), ('turtle', 60, 60, 40, G)],
    [('cube', 40, 40, 40, G), ('cube', 40, 40, 40, PINK), ('cube', 40, 40, 40, G), ('cube', 40, 40, 40, PINK),
     ('fish', 50, 50, 50, ORANGE), ('fish', 50, 50, 50, ORANGE), ('boat', 80, 50, 40, BROWN)],
    [('cube', 40, 40, 40, WHITE)] * 4 + [('bottle', 50, 50, 50, B), ('bottle', 50, 50, 50, B), ('hat', 60, 60, 40, Y)],
    [('cube', 40, 40, 40, R), ('cube', 40, 40, 40, Y), ('cube', 40, 40, 40, G), ('cube', 40, 40, 40, B),
     ('cube', 40, 40, 40, R), ('cube', 40, 40, 40, G)] + [('sack', 45, 45, 45, '#8C7B6B')] * 3 + [('rice', 60, 60, 40, '#E2B23C')] * 2,
    [('cube', 40, 40, 60, R), ('cube', 40, 40, 60, Y), ('cube', 40, 40, 60, G), ('cube', 40, 40, 60, B),
     ('cube', 40, 40, 60, R), ('cube', 40, 40, 60, G)] + [('parcel', 50, 50, 50, BROWN)] * 2 + [('buoy', 50, 50, 50, R)] * 2,
    [('cube', 40, 40, 40, R)] * 2 + [('cube', 40, 40, 40, G)] + [('cube', 40, 40, 40, R)] * 2 + [('cube', 40, 40, 40, G)]
    + [('bottle', 50, 50, 50, B)] * 2 + [('sack', 45, 45, 45, BROWN)] * 3,
]

def shade(hex_color, k):
    v = [int(hex_color[i:i + 2], 16) for i in (1, 3, 5)]
    return '#' + ''.join(f'{max(0, min(255, round(c * k))):02X}' for c in v)

def mission_object(kind, x, y, w, l, h, color):
    """Compound: first part carries physics (cm), the rest are fixed decorations in local coordinates."""
    w, l, h = w / 10, l / 10, h / 10
    mass = 60 if w * l * h < 100 else 90
    if kind == 'hat':  # stepped cone: physics base + three rings
        base = part(x, y, 0.6, [w, l, 1.2], color, {"mass": 40, "friction": 0.5}, True)
        deco = [part(0, 0, 1.0, [w * .7, l * .7, 1.0], shade(color, .95)), part(0, 0, 1.9, [w * .45, l * .45, 1.0], shade(color, .9)),
                part(0, 0, 2.7, [w * .2, l * .2, .8], shade(color, .85))]
        return {"type": "compound", "objects": [base, *deco]}
    body = part(x, y, h / 2, [w, l, h], color, {"mass": mass, "friction": 0.5}, True)
    top = h / 2
    deco = {
        'cube': [],
        'buoy': [part(0, 0, 0, [w + .1, l + .1, h * .25], '#FFFFFF')],
        'turtle': [part(0, 0, top, [w * .8, l * .7, .2], shade(color, .65)), part(0, l / 2 + .5, -h / 4, [1.4, 1.2, 1.2], shade(color, 1.15))],
        'fish': [part(0, -l / 2 - .5, 0, [.4, 1.2, h * .6], shade(color, .8))],
        'boat': [part(0, 0, top, [w * .8, l * .6, .2], '#D9B98A'), part(0, l * .1, top + .8, [w * .25, l * .3, 1.6], WHITE)],
        'bottle': [part(0, 0, top + .4, [w * .4, l * .4, .8], WHITE)],
        'sack': [part(0, 0, top + .3, [w * .35, l * .35, .6], shade(color, .7))],
        'rice': [part(0, 0, 0, [w + .1, l + .1, .5], BROWN)],
        'parcel': [part(0, 0, top, [w + .02, .8, .1], '#E6D3A3'), part(0, 0, top, [.8, l + .02, .1], '#E6D3A3')],
    }[kind]
    return {"type": "compound", "objects": [body, *deco]} if deco else body

entries = []
for i in range(6):
    f = json.loads((fields / f'{i}.json').read_text(encoding='utf-8'))
    W, H = f['width'], f['height']
    from PIL import Image
    px = Image.open(fields / f'{i}.webp').size[0]
    shutil.copyfile(fields / f'{i}.webp', maps / f'mindx-online-{i}.webp')
    cx = lambda x: round((x - W / 2) / 10, 2)
    cy = lambda y: round((H / 2 - y) / 10, 2)
    blocks = f.get('blocks', [])
    assert len(blocks) == len(SPECS[i]), f'board {i}: {len(blocks)} blocks vs {len(SPECS[i])} specs'
    objects = [mission_object(k, cx(b['x']), cy(b['y']), w, l, h, c) for b, (k, w, l, h, c) in zip(blocks, SPECS[i])]
    heading = f['start']['heading']  # field heading: 0 = up, 90 = right (clockwise)
    world = {"worldName": "custom", "options": {
        "imageURL": f"textures/maps/mindX/mindx-online-{i}.webp", "groundType": "box",
        "length": 100, "width": 100, "uScale": 1, "vScale": 1, "imageScale": round(W / px, 5),
        "timer": "down", "timerDuration": 120, "timerEnd": "stopRobot",
        "wall": True, "wallHeight": 7.7, "wallThickness": 4.5, "wallColor": "#1A1A1A",
        "groundFriction": 1, "wallFriction": 0.1, "groundRestitution": 0, "wallRestitution": 0.1,
        "restartAnimationOnRun": False, "startPos": "center", "startPosXYZStr": "", "startRotStr": "",
        "startPosXYZ": [cx(f['start']['x']), cy(f['start']['y']), 0], "startRot": heading,
        "arenaStartPosXYZ": None, "arenaStartRot": None, "objects": objects}}
    (worlds / f'mindx-online-{i}.json').write_text(json.dumps(world, ensure_ascii=False, indent=1), encoding='utf-8')
    entries.append({"id": f"mindx-online-{i}-Elementary", "title": f"mindX Online · {f['name']}", "level": 2,
                    "family": "PRACTICE", "group": "mindX Online",
                    "url": f"worlds/missions/mindX/mindx-online-{i}.json",
                    "image": f"textures/maps/mindX/mindx-online-{i}.webp",
                    "objects": len(objects), "mode": "objects"})

import hashlib
for i, e in enumerate(entries):
    e['url'] += '?v=' + hashlib.md5((worlds / f'mindx-online-{i}.json').read_bytes()).hexdigest()[:8]
practice_file = repo / 'public/robolab/practice.json'
practice = [e for e in json.loads(practice_file.read_text(encoding='utf-8')) if not e['id'].startswith('mindx-online-')]
practice_file.write_text(json.dumps(entries + practice, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
# Add the boards to Gears "Worlds > Select World > Missions" as well.
import hashlib
menu_file = gears / 'js/worlds/world_Missions.js'
lines = [l for l in menu_file.read_text(encoding='utf-8').split('\n') if 'worlds/missions/mindX/' not in l]
at = next(i for i, l in enumerate(lines) if "option: 'jsonFile'" in l)
at = next(i for i in range(at, len(lines)) if lines[i].strip() == 'options: [') + 1
rows = []
for i, e in enumerate(entries):
    h = hashlib.md5((worlds / f'mindx-online-{i}.json').read_bytes()).hexdigest()[:8]
    rows.append(f"        ['{e['title']}', '{e['url']}'],")
menu_file.write_text('\n'.join(lines[:at] + rows + lines[at:]), encoding='utf-8')

print('built', [e['id'] for e in entries])
