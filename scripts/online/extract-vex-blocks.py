"""Extract official VEXcode block wording (English) for IQ, GO and common blocks from the bundled
VEXcode editor (public/editor/dist/main.bundle.js) into app/online/slides/vex-blocks.json.

The bundle holds one block-message dictionary per language; the English one is found by an anchor
string and read up to its closing brace.
"""
import json, re
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
src = (repo / 'public/editor/dist/main.bundle.js').read_text(encoding='utf-8', errors='ignore')
out = {}
for anchor in ('"iq_drivetrain_turn_to_heading":"turn to heading %1 degrees %2"', '"go_drivetrain_turn_to_heading":"turn to heading %1 degrees %2"', '"com_control_if_then":"if %1 then"'):
    at = src.index(anchor)
    start, end = src.rfind('{', 0, at), src.index('}', at)
    for key, val in re.findall(r'"([a-z0-9_ ]+)":"([^"]*)"', src[start:end]):
        if re.match(r'(iq|go)_(drivetrain|control|sensing|events|looks|sounds|motion|variables|magnet)|com_(control|variables|operator|events)|exp_magnet', key):
            out.setdefault(key, val.replace('%%', '%'))
need = ['iq_drivetrain_drive_for', 'iq_drivetrain_turn_for', 'iq_sensing_color_detects_color', 'go_sensing_eye_detect', 'go_magnet_energize', 'com_control_if_then', 'com_control_forever']
missing = [k for k in need if k not in out]
assert not missing, missing
dest = repo / 'app/online/slides/vex-blocks.json'
dest.write_text(json.dumps(dict(sorted(out.items())), ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print(len(out), 'templates ->', dest)
