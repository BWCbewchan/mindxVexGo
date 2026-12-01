/**
 * Platform-aware block programs for the slides. A program is a tree of operations;
 * the renderer writes each operation in the wording of VEXcode GO, VEXcode IQ or LEGO SPIKE (word blocks)
 * and draws C-shaped blocks for loops and conditions, like the real editors.
 */
import type { PlatformId } from '../model';
import vexBlocks from './vex-blocks.json';

export type Side = 'left' | 'right' | 'both' | 'front';
export type Cond =
  | { t: 'dark'; side: 'left' | 'right' | 'both' | 'one' }
  | { t: 'near'; cm: number }
  | { t: 'free'; side: 'left' | 'right' | 'front' }
  | { t: 'color'; color: 'red' | 'blue' | 'green' | 'yellow' }
  | { t: 'var'; name: string; eq: number };
/** A call argument; { cm } is a length shown in mm on VEX and cm on LEGO. */
export type Arg = string | number | { cm: number };
export type Op =
  | { op: 'start' } | { op: 'drive'; cm: number | string; back?: boolean } | { op: 'driveOn' } | { op: 'turn'; deg: number | string; dir: 'left' | 'right' }
  | { op: 'stop' } | { op: 'heading'; deg: number } | { op: 'wait'; s: number } | { op: 'waitUntil'; cond: Cond }
  | { op: 'forever'; body: Op[] } | { op: 'repeat'; n: number | string; body: Op[] } | { op: 'until'; cond: Cond; body: Op[] }
  | { op: 'if'; cond: Cond; body: Op[]; elifs?: { cond: Cond; body: Op[] }[]; else?: Op[] }
  | { op: 'pen'; down: boolean } | { op: 'sound' } | { op: 'magnet'; on: boolean }
  | { op: 'set'; name: string; value: number } | { op: 'change'; name: string; by: number }
  | { op: 'define'; name: string; params?: string[]; body: Op[] } | { op: 'call'; name: string; args?: Arg[] }
  | { op: 'comment'; text: string };

// ---- builders (short names keep the lesson data readable) ----
export const B = {
  start: (): Op => ({ op: 'start' }), drive: (cm: number | string, back = false): Op => ({ op: 'drive', cm, back }), driveOn: (): Op => ({ op: 'driveOn' }),
  right: (deg: number | string): Op => ({ op: 'turn', deg, dir: 'right' }), left: (deg: number | string): Op => ({ op: 'turn', deg, dir: 'left' }),
  stop: (): Op => ({ op: 'stop' }), heading: (deg: number): Op => ({ op: 'heading', deg }), wait: (s: number): Op => ({ op: 'wait', s }),
  waitUntil: (cond: Cond): Op => ({ op: 'waitUntil', cond }), forever: (...body: Op[]): Op => ({ op: 'forever', body }),
  repeat: (n: number | string, ...body: Op[]): Op => ({ op: 'repeat', n, body }), until: (cond: Cond, ...body: Op[]): Op => ({ op: 'until', cond, body }),
  if: (cond: Cond, body: Op[], extra: { elifs?: { cond: Cond; body: Op[] }[]; else?: Op[] } = {}): Op => ({ op: 'if', cond, body, ...extra }),
  pen: (down: boolean): Op => ({ op: 'pen', down }), sound: (): Op => ({ op: 'sound' }), magnet: (on: boolean): Op => ({ op: 'magnet', on }),
  set: (name: string, value: number): Op => ({ op: 'set', name, value }), change: (name: string, by: number): Op => ({ op: 'change', name, by }),
  define: (name: string, params: string[], ...body: Op[]): Op => ({ op: 'define', name, params, body }), call: (name: string, ...args: Arg[]): Op => ({ op: 'call', name, args }),
  note: (text: string): Op => ({ op: 'comment', text }),
  dark: (side: 'left' | 'right' | 'both' | 'one'): Cond => ({ t: 'dark', side }), near: (cm: number): Cond => ({ t: 'near', cm }),
  free: (side: 'left' | 'right' | 'front'): Cond => ({ t: 'free', side }), color: (color: 'red' | 'blue' | 'green' | 'yellow'): Cond => ({ t: 'color', color }),
  isVar: (name: string, eq: number): Cond => ({ t: 'var', name, eq }),
};

type Cat = 'event' | 'motion' | 'control' | 'sensing' | 'looks' | 'variable' | 'myblock' | 'magnet' | 'comment';
const COLOR: Record<PlatformId, Record<Cat, string>> = {
  // VEXcode palette: Events yellow, Drivetrain blue, Control gold, Sensing light blue, Variables orange, My Blocks pink
  vexgo: { event: '#E6B800', motion: '#4C97FF', control: '#E0A321', sensing: '#4EB7E6', looks: '#9966FF', variable: '#FF8C1A', myblock: '#FF6680', magnet: '#4C97FF', comment: '#B8C2BC' },
  vexiq: { event: '#E6B800', motion: '#4C97FF', control: '#E0A321', sensing: '#4EB7E6', looks: '#9966FF', variable: '#FF8C1A', myblock: '#FF6680', magnet: '#0FBD8C', comment: '#B8C2BC' },
  // LEGO SPIKE word-block palette
  lego: { event: '#F5C400', motion: '#FF4CCD', control: '#FFB515', sensing: '#4C97FF', looks: '#9966FF', variable: '#FF8C1A', myblock: '#FF6680', magnet: '#0090F5', comment: '#B8C2BC' },
};

const VEX = vexBlocks as Record<string, string>;

/** Official VEXcode wording: tries iq_/go_ first, then the shared com_ block, then a fallback. */
function T(p: PlatformId, key: string, args: (string | number)[], fallback: string): string {
  const prefix = p === 'vexiq' ? ['iq_', 'go_', 'com_'] : ['go_', 'com_', 'iq_'];
  const tpl = prefix.map(x => VEX[x + key]).find(Boolean) ?? fallback;
  return tpl.replace(/%(\d)/g, (_, n) => { const v = args[Number(n) - 1]; return v === undefined ? '' : String(v); }).replace(/\s+/g, ' ').trim();
}
const dd = (x: string) => `[${x}]`;   // dropdown field
const num = (x: number | string) => `(${x})`; // number slot
const bool = (x: string) => `‹${x}›`; // hexagonal boolean slot

// VEX IQ device names as configured in the mindX robot; VEX GO Code Base has one Eye sensor.
const IQ = { left: 'LeftOptical', right: 'RightOptical', front: 'FrontDistance', claw: 'ClawMotor' } as const;
const lego = { red: 'red', blue: 'blue', green: 'green', yellow: 'yellow' } as Record<string, string>;

function cond(p: PlatformId, c: Cond): string {
  if (p === 'lego') switch (c.t) {
    case 'dark': return c.side === 'both' ? `${bool('(C) reflection < (30) %')} and ${bool('(D) reflection < (30) %')}` : bool(`(${c.side === 'right' ? 'D' : 'C'}) reflection < (30) %`);
    case 'near': return bool(`(F) is closer than (${c.cm}) cm?`);
    case 'free': return bool(`(${c.side === 'right' ? 'E' : c.side === 'left' ? 'B' : 'F'}) distance > (25) cm`);
    case 'color': return bool(`(C) is color [${lego[c.color]}]?`);
    case 'var': return bool(`(${c.name}) = (${c.eq})`);
  }
  const iq = p === 'vexiq';
  const bright = (side: 'left' | 'right') => iq ? T(p, 'sensing_optical_brightness', [dd(IQ[side])], '%1 brightness in %') : T(p, 'sensing_eye_brightness', [], 'eye brightness in %');
  switch (c.t) {
    case 'dark':
      if (c.side === 'both') return iq ? T(p, 'operator_and', [bool(`(${bright('left')}) < (30)`), bool(`(${bright('right')}) < (30)`)], '%1 and %2') : bool(`(${bright('left')}) < (30)`);
      return bool(`(${bright(c.side === 'right' ? 'right' : 'left')}) < (30)`);
    case 'near': return iq ? bool(`(${T(p, 'sensing_distance_from', [dd(IQ.front), dd('mm')], '%1 distance in %2')}) < (${c.cm * 10})`) : bool(T(p, 'sensing_eye_found_object', [], 'eye found an object?'));
    case 'free': {
      if (!iq) return bool(T(p, 'operator_not', [bool(T(p, 'sensing_eye_found_object', [], 'eye found an object?'))], 'not %1'));
      const dev = c.side === 'right' ? 'RightDistance' : c.side === 'left' ? 'LeftDistance' : IQ.front;
      return bool(T(p, 'operator_not', [bool(T(p, 'sensing_distance_found_object', [dd(dev)], '%1 found an object?'))], 'not %1'));
    }
    case 'color': return bool(iq ? T(p, 'sensing_color_detects_color', [dd(IQ.left), dd(c.color)], '%1 detects %2?') : T(p, 'sensing_eye_detect', [dd(c.color === 'yellow' ? 'red' : c.color)], 'eye detects %1?'));
    case 'var': return bool(`(${c.name}) = (${c.eq})`);
  }
}

type Line = { text: string; cat: Cat; kind: 'stack' | 'hat' | 'cap' };
function line(p: PlatformId, o: Op): Line {
  if (p === 'lego') return legoLine(o);
  const iq = p === 'vexiq';
  switch (o.op) {
    case 'start': return { text: T(p, 'events_when_started', [], 'when started'), cat: 'event', kind: 'hat' };
    case 'drive': return { text: T(p, 'drivetrain_drive_for', [dd(o.back ? 'reverse' : 'forward'), num(typeof o.cm === 'number' ? o.cm * 10 : o.cm), dd('mm')], 'drive %1 for %2 %3'), cat: 'motion', kind: 'stack' };
    case 'driveOn': return { text: T(p, 'drivetrain_drive', [dd('forward')], 'drive %1'), cat: 'motion', kind: 'stack' };
    case 'turn': return { text: T(p, 'drivetrain_turn_for', [dd(o.dir), num(o.deg)], 'turn %1 for %2 degrees'), cat: 'motion', kind: 'stack' };
    case 'stop': return { text: T(p, 'drivetrain_stop_driving', [], 'stop driving'), cat: 'motion', kind: 'stack' };
    case 'heading': return { text: T(p, 'drivetrain_turn_to_heading', [num(o.deg)], 'turn to heading %1 degrees'), cat: 'motion', kind: 'stack' };
    case 'wait': return { text: T(p, 'control_wait', [num(o.s)], 'wait %1 seconds'), cat: 'control', kind: 'stack' };
    case 'waitUntil': return { text: T(p, 'control_wait_until', [cond(p, o.cond)], 'wait until %1'), cat: 'control', kind: 'stack' };
    case 'pen': return { text: `move pen ${dd(o.down ? 'down' : 'up')}`, cat: 'looks', kind: 'stack' };
    case 'sound': return { text: iq ? T(p, 'sounds_play_sound', [dd('tada')], 'play sound %1') : `play sound ${dd('tada')}`, cat: 'looks', kind: 'stack' };
    case 'magnet': return iq ? { text: T(p, 'motion_spin_for', [dd(IQ.claw), dd(o.on ? 'close' : 'open'), num(90), dd('degrees')], 'spin %1 %2 for %3 %4'), cat: 'magnet', kind: 'stack' }
      : { text: T(p, 'magnet_energize', [dd('Magnet'), dd(o.on ? VEX.go_magnet_boost ?? 'boost' : VEX.go_magnet_drop ?? 'drop')], 'energize %1 to %2'), cat: 'magnet', kind: 'stack' };
    case 'set': return { text: T(p, 'variables_set_variable_to', [dd(o.name), num(o.value)], 'set %1 to %2'), cat: 'variable', kind: 'stack' };
    case 'change': return { text: T(p, 'variables_change_variable_by', [dd(o.name), num(o.by)], 'change %1 by %2'), cat: 'variable', kind: 'stack' };
    case 'call': return { text: `${o.name}${o.args?.length ? ' ' + o.args.map(a => num(typeof a === 'object' ? a.cm * 10 : a)).join(' ') : ''}`, cat: 'myblock', kind: 'stack' };
    case 'comment': return { text: o.text, cat: 'comment', kind: 'stack' };
    default: return { text: '', cat: 'control', kind: 'stack' };
  }
}
function legoLine(o: Op): Line {
  switch (o.op) {
    case 'start': return { text: 'when program starts', cat: 'event', kind: 'hat' };
    case 'drive': return { text: `move [${o.back ? '↓' : '↑'}] for (${o.cm}) [cm]`, cat: 'motion', kind: 'stack' };
    case 'driveOn': return { text: 'start moving [↑]', cat: 'motion', kind: 'stack' };
    case 'turn': return { text: `turn [${o.dir === 'right' ? '↻' : '↺'}] for (${o.deg}) degrees`, cat: 'motion', kind: 'stack' };
    case 'stop': return { text: 'stop moving', cat: 'motion', kind: 'stack' };
    case 'heading': return { text: `turn until yaw angle = (${o.deg})°`, cat: 'motion', kind: 'stack' };
    case 'wait': return { text: `wait (${o.s}) seconds`, cat: 'control', kind: 'stack' };
    case 'waitUntil': return { text: `wait until ${cond('lego', o.cond)}`, cat: 'control', kind: 'stack' };
    case 'pen': return { text: `set pen [${o.down ? 'down' : 'up'}]`, cat: 'looks', kind: 'stack' };
    case 'sound': return { text: 'start sound [Tada]', cat: 'looks', kind: 'stack' };
    case 'magnet': return { text: `run motor (A) for (${o.on ? 90 : -90}) degrees`, cat: 'magnet', kind: 'stack' };
    case 'set': return { text: `set [${o.name}] to (${o.value})`, cat: 'variable', kind: 'stack' };
    case 'change': return { text: `change [${o.name}] by (${o.by})`, cat: 'variable', kind: 'stack' };
    case 'call': return { text: `${o.name}${o.args?.length ? ' ' + o.args.map(a => `(${typeof a === 'object' ? a.cm : a})`).join(' ') : ''}`, cat: 'myblock', kind: 'stack' };
    case 'comment': return { text: o.text, cat: 'comment', kind: 'stack' };
    default: return { text: '', cat: 'control', kind: 'stack' };
  }
}

function Node({ p, o }: { p: PlatformId; o: Op }) {
  const c = COLOR[p];
  if (o.op === 'forever' || o.op === 'repeat' || o.op === 'until' || o.op === 'if' || o.op === 'define') {
    const isDef = o.op === 'define';
    const head = o.op === 'forever' ? T(p, 'control_forever', [], 'forever') : o.op === 'repeat' ? T(p, 'control_repeat', [num(o.n)], 'repeat %1') : o.op === 'until' ? T(p, 'control_repeat_until', [cond(p, o.cond)], 'repeat until %1') : o.op === 'if' ? T(p, 'control_if_then', [cond(p, o.cond)], 'if %1 then') : `define ${o.name}${o.params?.length ? ' ' + o.params.map(x => `(${x})`).join(' ') : ''}`;
    const col = isDef ? c.myblock : c.control;
    const sections: { label?: string; body: Op[] }[] = [{ body: o.body }];
    if (o.op === 'if') { o.elifs?.forEach(e => sections.push({ label: T(p, 'control_if_then_else_if', [cond(p, e.cond)], 'else if %1 then'), body: e.body })); if (o.else) sections.push({ label: T(p, 'control_if_then_else', [], 'else'), body: o.else }); }
    return <div className={'bk-c' + (isDef ? ' bk-def' : '')} style={{ ['--bc' as string]: col }}>
      <div className="bk-head">{head}</div>
      {sections.map((s, i) => <div key={i}>
        {s.label && <div className="bk-mid">{s.label}</div>}
        <div className="bk-body">{s.body.map((b, j) => <Node key={j} p={p} o={b} />)}</div>
      </div>)}
      {o.op !== 'forever' && !isDef && <div className="bk-foot" />}
      {o.op === 'forever' && <div className="bk-foot bk-cap" />}
    </div>;
  }
  const l = line(p, o);
  return <div className={`bk bk-${l.kind}` + (l.cat === 'comment' ? ' bk-comment' : '')} style={{ ['--bc' as string]: c[l.cat] }}>{l.text}</div>;
}

export function BlockProgram({ program, platform }: { program: Op[]; platform: PlatformId }) {
  return <div className="bk-script" aria-label="Chương trình mẫu">{program.map((o, i) => <Node key={i} p={platform} o={o} />)}</div>;
}
