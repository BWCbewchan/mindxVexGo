"""Extract the VEX GO / VEX IQ block wording students see in RoboCode (/blocky) into
app/online/slides/robocode-blocks.json, so slides and command tables match the editor exactly.

Source: the built RoboCode bundle public/blocky/assets/robotBlocks-*.js (VEX blocks come from
scripts/robot-blocky-patches/01-vexcode-blocks.patch).
"""
import glob, json, re
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
bundle = glob.glob(str(repo / 'public/blocky/assets/robotBlocks-*.js'))
assert len(bundle) == 1, bundle
src = Path(bundle[0]).read_text(encoding='utf-8', errors='ignore')
out = {k: v for k, v in re.findall(r"type:`((?:vex|robot)_[a-z_0-9]+)`,message0:`([^`]*)`", src)}
for msg in ('CONTROLS_IF_MSG_IF', 'CONTROLS_IF_MSG_ELSE', 'CONTROLS_IF_MSG_ELSEIF'):
    m = re.search(msg + r'=`([^`]*)`', src)
    if m: out[msg] = m.group(1)
need = ['vex_drive_for', 'vex_turn_for', 'vex_turn_to_heading', 'vex_eye_detects', 'vex_iq_optical_color', 'vex_iq_distance_object', 'vex_energize_magnet', 'vex_forever', 'robot_spin_motor_for']
missing = [k for k in need if k not in out]
assert not missing, missing
dest = repo / 'app/online/slides/robocode-blocks.json'
dest.write_text(json.dumps(dict(sorted(out.items())), ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print(len(out), 'RoboCode block messages ->', dest)
