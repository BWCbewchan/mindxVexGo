'use client';
/**
 * Draws programs as RoboCode (/blocky) renders them: same scratch-style geometry, colours, font and
 * field shapes as the Blockly SVG in the RoboCode editor (paths copied from its flyout output).
 */
import { useEffect, useState, type ReactNode } from 'react';
import type { PlatformId } from '../model';
import type { Cond, Op } from './blocks';
import robocodeBlocks from './robocode-blocks.json';

const RC = robocodeBlocks as Record<string, string>;

type Cat = 'event' | 'motion' | 'sensing' | 'control' | 'operators' | 'variables' | 'myblocks' | 'looks' | 'magnet';
const COL: Record<Cat, [string, string]> = {
  event: ['#ffbf00', '#cc9900'], motion: ['#4c97ff', '#3373cc'], sensing: ['#5cb1d6', '#2e8eb8'], control: ['#ffab19', '#cf8b17'],
  operators: ['#59c059', '#389438'], variables: ['#ff8c1a', '#db6e00'], myblocks: ['#ff6680', '#ff3355'], looks: ['#9966ff', '#774dcb'], magnet: ['#2458a6', '#173c73'],
};
const FONT = '600 16px "Segoe UI", Arial, sans-serif';
const ARROW = 'data:image/svg+xml;base64,PHN2ZyBpZD0iTGF5ZXJfMSIgZGF0YS1uYW1lPSJMYXllciAxIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMi43MSIgaGVpZ2h0PSI4Ljc5IiB2aWV3Qm94PSIwIDAgMTIuNzEgOC43OSI+PHRpdGxlPmRyb3Bkb3duLWFycm93PC90aXRsZT48ZyBvcGFjaXR5PSIwLjEiPjxwYXRoIGQ9Ik0xMi43MSwyLjQ0QTIuNDEsMi40MSwwLDAsMSwxMiw0LjE2TDguMDgsOC4wOGEyLjQ1LDIuNDUsMCwwLDEtMy40NSwwTDAuNzIsNC4xNkEyLjQyLDIuNDIsMCwwLDEsMCwyLjQ0LDIuNDgsMi40OCwwLDAsMSwuNzEuNzFDMSwwLjQ3LDEuNDMsMCw2LjM2LDBTMTEuNzUsMC40NiwxMiwuNzFBMi40NCwyLjQ0LDAsMCwxLDEyLjcxLDIuNDRaIiBmaWxsPSIjMjMxZjIwIi8+PC9nPjxwYXRoIGQ9Ik02LjM2LDcuNzlhMS40MywxLjQzLDAsMCwxLTEtLjQyTDEuNDIsMy40NWExLjQ0LDEuNDQsMCwwLDEsMC0yYzAuNTYtLjU2LDkuMzEtMC41Niw5Ljg3LDBhMS40NCwxLjQ0LDAsMCwxLDAsMkw3LjM3LDcuMzdBMS40MywxLjQzLDAsMCwxLDYuMzYsNy43OVoiIGZpbGw9IiNmZmYiLz48L3N2Zz4=';
const GEAR = 'm4.203,7.296 0,1.368 -0.92,0.677 -0.11,0.41 0.9,1.559 0.41,0.11 1.043,-0.457 1.187,0.683 0.127,1.134 0.3,0.3 1.8,0 0.3,-0.299 0.127,-1.138 1.185,-0.682 1.046,0.458 0.409,-0.11 0.9,-1.559 -0.11,-0.41 -0.92,-0.677 0,-1.366 0.92,-0.677 0.11,-0.41 -0.9,-1.559 -0.409,-0.109 -1.046,0.458 -1.185,-0.682 -0.127,-1.138 -0.3,-0.299 -1.8,0 -0.3,0.3 -0.126,1.135 -1.187,0.682 -1.043,-0.457 -0.41,0.11 -0.899,1.559 0.108,0.409z';
const NOTCH = 'c 2,0 3,1 4,2 l 4,4 c 1,1 2,2 4,2 h 12 c 2,0 3,-1 4,-2 l 4,-4 c 1,-1 2,-2 4,-2';
const NOTCH_R = 'c -2,0 -3,1 -4,2 l -4,4 c -1,1 -2,2 -4,2 h -12 c -2,0 -3,-1 -4,-2 l -4,-4 c -1,-1 -2,-2 -4,-2';

// Measure like Blockly does: an SVG <text> in the block font (canvas metrics differ for glyphs such as ▶).
let probe: SVGTextElement | null = null;
const widths = new Map<string, number>();
function tw(text: string) {
  if (typeof document === 'undefined') return text.length * 8.6;
  const hit = widths.get(text); if (hit !== undefined && document.fonts?.status === 'loaded') return hit;
  if (!probe) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('style', 'position:absolute;left:-9999px;top:0;width:0;height:0;overflow:hidden');
    probe = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    probe.setAttribute('style', `font:${FONT};white-space:pre`);
    svg.appendChild(probe); document.body.appendChild(svg);
  }
  probe.textContent = text;
  const w = probe.getComputedTextLength();
  widths.set(text, w); return w;
}

// ---------- block specs ----------
type Item = {t:'editor'; width:number; control:ReactNode} | { t: 'label'; text: string } | { t: 'dd'; text: string } | { t: 'num'; text: string } | { t: 'slot' } | { t: 'block'; b: Spec } | { t: 'gear' };
type Row = { label?: string; head?: Item[]; body: Spec[] };
type Spec = { shape: 'stack' | 'hat' | 'cap' | 'reporter' | 'boolean' | 'c' | 'define'; cat: Cat; items: Item[]; rows?: Row[]; capBottom?: boolean; ifStyle?: boolean };
const L = (text: string): Item => ({ t: 'label', text });
const D = (text: string): Item => ({ t: 'dd', text });
const N = (text: string | number): Item => ({ t: 'num', text: String(text) });
const K = (b: Spec): Item => ({ t: 'block', b });
/** A value input: numbers sit in white shadows, My Block parameters are pink argument reporters and
 *  "a / b" becomes a green operator reporter, as RoboCode draws them. */
function V(v: string | number): Item {
  const text = String(v).trim();
  if (/^-?\d+(\.\d+)?$/.test(text)) return N(text);
  const m = text.match(/^(.+?)\s*([+\-*/])\s*(.+)$/);
  if (m) return K({ shape: 'reporter', cat: 'operators', items: [V(m[1]), L(m[2]), V(m[3])] });
  return K({ shape: 'reporter', cat: 'myblocks', items: [L(text)] });
}

/** Splits a RoboCode message template ("drive %1 for %2 %3 ▶") into label and field items. */
function tpl(key: string, fallback: string, args: Item[]): Item[] {
  const out: Item[] = [];
  for (const part of (RC[key] ?? fallback).split(/(%\d)/)) {
    const m = part.match(/^%(\d)$/);
    if (m) { const a = args[Number(m[1]) - 1]; if (a) out.push(a); continue; }
    const text = part.trim(); if (text) out.push(L(text));
  }
  return out;
}

function condSpec(p: PlatformId, c: Cond): Spec {
  const bool = (cat: Cat, items: Item[]): Spec => ({ shape: 'boolean', cat, items });
  const rep = (cat: Cat, items: Item[]): Spec => ({ shape: 'reporter', cat, items });
  const cmp = (left: Spec, op: string, right: string | number) => bool('operators', [K(left), D(op), N(right)]);
  if (p === 'lego') switch (c.t) {
    case 'dark': return cmp(rep('sensing', [D(c.side === 'right' ? 'D' : 'C'), L('reflection')]), '<', 30);
    case 'near': return bool('sensing', [D('F'), L('is closer than'), N(c.cm), D('cm'), L('?')]);
    case 'free': return cmp(rep('sensing', [D(c.side === 'right' ? 'E' : c.side === 'left' ? 'B' : 'F'), L('distance in'), D('cm')]), '>', 25);
    case 'color': return bool('sensing', [D('C'), L('is color'), D(c.color), L('?')]);
    case 'var': return cmp(rep('variables', [L(c.name)]), '=', c.eq);
  }
  const iq = p === 'vexiq';
  const detects = (colour: string) => bool('sensing', iq ? tpl('vex_iq_optical_color', 'Optical detects %1 ?', [D(colour)]) : tpl('vex_eye_detects', 'eye detects %1 ?', [D(colour)]));
  switch (c.t) {
    case 'dark': return detects('black');
    case 'color': return detects(c.color);
    case 'near': return cmp(rep('sensing', [L(iq ? RC.vex_iq_distance_object ?? 'Distance object distance in mm' : RC.vex_distance ?? 'distance in mm')]), '<', c.cm * 10);
    case 'free': return bool('operators', [L('not'), K(bool('sensing', [L(iq ? RC.vex_iq_distance_found ?? 'Distance found an object?' : RC.vex_distance_found ?? 'distance found an object?')]))]);
    case 'var': return cmp(rep('variables', [L(c.name)]), '=', c.eq);
  }
}

function spec(p: PlatformId, o: Op): Spec {
  const lego = p === 'lego', iq = p === 'vexiq';
  const stack = (cat: Cat, items: Item[]): Spec => ({ shape: 'stack', cat, items });
  const mm = (cm: number | string) => typeof cm === 'number' ? (lego ? cm : cm * 10) : cm;
  switch (o.op) {
    case 'start': return { shape: 'hat', cat: 'event', items: [L(lego ? 'when program starts' : 'when started')] };
    case 'drive': return lego ? stack('motion', [L('move'), D(o.back ? '↓' : '↑'), L('for'), V(mm(o.cm)), D('cm')])
      : stack('motion', tpl('vex_drive_for', 'drive %1 for %2 %3 ▶', [D(o.back ? 'reverse' : 'forward'), V(mm(o.cm)), D('mm')]));
    case 'driveOn': return lego ? stack('motion', [L('start moving'), D('↑')]) : stack('motion', tpl('vex_drive', 'drive %1', [D('forward')]));
    case 'turn': return lego ? stack('motion', [L('turn'), D(o.dir === 'right' ? '↻' : '↺'), L('for'), V(o.deg), L('degrees')])
      : stack('motion', tpl('vex_turn_for', 'turn %1 for %2 degrees ▶', [D(o.dir), V(o.deg)]));
    case 'stop': return stack('motion', lego ? [L('stop moving')] : tpl('vex_stop_driving', 'stop driving', []));
    case 'heading': return lego ? stack('motion', [L('turn until yaw ='), N(o.deg)]) : stack('motion', tpl('vex_turn_to_heading', 'turn to heading %1 degrees ▶', [N(o.deg)]));
    case 'wait': return stack('control', tpl('vex_wait', 'wait %1 seconds', [N(o.s)]));
    case 'waitUntil': return stack('control', tpl('vex_wait_until', 'wait until %1', [K(condSpec(p, o.cond))]));
    case 'pen': return stack('looks', [L('move pen'), D(o.down ? 'down' : 'up')]);
    case 'sound': return stack('looks', lego ? [L('start sound'), D('Tada')] : tpl('vex_print', 'print %1 on Brain', [N('Done!')]));
    case 'magnet': return lego ? stack('motion', [D('A'), L('run for'), N(o.on ? 90 : -90), D('degrees')])
      : iq ? stack('motion', tpl('robot_spin_motor_for', 'spin %1 %2 for %3 %4', [D('Motor1'), D(o.on ? 'forward' : 'reverse'), N(90), D('degrees')]))
        : stack('magnet', tpl('vex_energize_magnet', 'energize magnet to %1', [D(o.on ? 'boost' : 'drop')]));
    case 'set': return stack('variables', [L('set'), D(o.name), L('to'), N(o.value)]);
    case 'change': return stack('variables', [L('change'), D(o.name), L('by'), N(o.by)]);
    case 'call': return stack('myblocks', [L(o.name), ...(o.args ?? []).map(a => V(typeof a === 'object' ? (lego ? a.cm : a.cm * 10) : a))]);
    case 'comment': return stack('looks', [L(o.text)]);
    case 'forever': return { shape: 'c', cat: 'control', items: tpl('vex_forever', 'forever', []), rows: [{ body: o.body.map(b => spec(p, b)) }], capBottom: true };
    case 'repeat': return { shape: 'c', cat: 'control', items: tpl('vex_repeat', 'repeat %1', [V(o.n)]), rows: [{ body: o.body.map(b => spec(p, b)) }] };
    case 'until': return { shape: 'c', cat: 'control', items: tpl('vex_repeat_until', 'repeat until %1', [K(condSpec(p, o.cond))]), rows: [{ body: o.body.map(b => spec(p, b)) }] };
    case 'if': {
      const rows: Row[] = [{ label: 'do', body: o.body.map(b => spec(p, b)) }];
      for (const e of o.elifs ?? []) rows.push({ label: 'do', head: [L(RC.CONTROLS_IF_MSG_ELSEIF ?? 'else if'), K(condSpec(p, e.cond))], body: e.body.map(b => spec(p, b)) });
      if (o.else) rows.push({ label: RC.CONTROLS_IF_MSG_ELSE ?? 'else', body: o.else.map(b => spec(p, b)) });
      return { shape: 'c', cat: 'control', ifStyle: true, items: [{ t: 'gear' }, L(RC.CONTROLS_IF_MSG_IF ?? 'if'), K(condSpec(p, o.cond))], rows };
    }
    case 'define': return { shape: 'define', cat: 'myblocks', items: [L('define'), K({ shape: 'stack', cat: 'myblocks', items: [L(o.name), ...(o.params ?? []).map(x => K({ shape: 'reporter', cat: 'myblocks', items: [L(x)] }))] })] };
  }
}

// ---------- layout + drawing ----------
type Drawn = { w: number; h: number; node: (x: number, y: number, key?: string | number) => ReactNode };

function itemSize(it: Item): { w: number; h: number } {
  switch (it.t) {
    case 'editor': return {w:it.width,h:35};
    case 'label': return { w: tw(it.text), h: 22 };
    case 'dd': return { w: 8 + tw(it.text) + 8 + 12 + 8, h: 35 };
    case 'num': return { w: Math.max(40, tw(it.text) + 22), h: 32 };
    case 'slot': return { w: 48, h: 32 };
    case 'gear': return { w: 16, h: 16 };
    case 'block': { const d = layout(it.b); return { w: d.w, h: d.h }; }
  }
}

function drawItems(items: Item[], x0: number, rowH: number, rowY: number, stroke: string, gap = 8) {
  const out: ReactNode[] = []; let x = x0;
  items.forEach((it, i) => {
    const s = itemSize(it), y = rowY + (rowH - s.h) / 2;
    if(it.t==='editor') out.push(<foreignObject key={i} x={x} y={y} width={s.w} height={s.h}>{it.control}</foreignObject>);
    else if (it.t === 'label') out.push(<text key={i} className="sb-text" x={x} y={rowY + rowH / 2} dominantBaseline="central">{it.text}</text>);
    else if (it.t === 'dd') out.push(<g key={i} transform={`translate(${x},${y})`}><rect rx="4" ry="4" width={s.w} height={35} stroke={stroke} fill="transparent" /><text className="sb-text" x="8" y="17.5" dominantBaseline="central">{it.text}</text><image href={ARROW} width="12" height="12" x={s.w - 20} y="11.5" /></g>);
    else if (it.t === 'num') out.push(<g key={i} transform={`translate(${x},${y})`}><path d={`m 16,0 h ${s.w - 32} a 16 16 0 0,1 16,16 a 16 16 0 0,1 -16,16 h ${-(s.w - 32)} a 16 16 0 0,1 -16,-16 a 16 16 0 0,1 16,-16 z`} fill="#fff" stroke={stroke} /><text className="sb-num" x={s.w / 2} y="16" dominantBaseline="central" textAnchor="middle">{it.text}</text></g>);
    else if (it.t === 'slot') out.push(<path key={i} d={`M ${x + 16},${y} h 16 l 16,16 l -16,16 h -16 l -16,-16 z`} fill={stroke} />);
    else if (it.t === 'gear') out.push(<g key={i} transform={`translate(${x},${y})`}><rect rx="4" ry="4" width="16" height="16" fill="rgba(0,0,0,.12)" /><path d={GEAR} fill="#fff" /><circle r="2.7" cx="8" cy="8" fill="rgba(0,0,0,.12)" /></g>);
    else out.push(<g key={i}>{layout(it.b).node(x, y)}</g>);
    x += s.w + (i < items.length - 1 ? gap : 0);
  });
  return { nodes: out, width: x - x0 };
}

const rowWidth = (items: Item[]) => items.reduce((w, it, i) => w + itemSize(it).w + (i ? 8 : 0), 0);
const rowHeight = (items: Item[]) => Math.max(0, ...items.map(it => itemSize(it).h));

function stackOf(body: Spec[]): { w: number; h: number; node: (x: number, y: number) => ReactNode } {
  const parts = body.map(layout);
  const h = parts.reduce((s, d) => s + d.h, 0), w = Math.max(0, ...parts.map(d => d.w));
  return { w, h, node: (x, y) => { let cy = y; return parts.map((d, i) => { const n = d.node(x, cy, i); cy += d.h; return n; }); } };
}

const cache = new WeakMap<Spec, Drawn>();
function layout(s: Spec): Drawn {
  const hit = cache.get(s); if (hit) return hit;
  const [fill, stroke] = COL[s.cat];
  let d: Drawn;
  if (s.shape === 'reporter' || s.shape === 'boolean') {
    const ih = rowHeight(s.items), h = Math.max(40, ih + 8), r = h / 2, boolean = s.shape === 'boolean';
    const firstInput = s.items[0] && s.items[0].t !== 'label', lastInput = s.items.at(-1) && s.items.at(-1)!.t !== 'label';
    // RoboCode: labels sit 20px in on booleans, inputs at the h/2 point
    const padL = boolean ? (firstInput ? r : 20) : firstInput ? 4 : 12, padR = boolean ? (lastInput ? r : 20) : lastInput ? 4 : 12;
    const w = padL + rowWidth(s.items) + padR, mid = w - 2 * r;
    const path = boolean ? `m ${r},0 h ${mid} l ${r},${r} l ${-r},${r} h ${-mid} l ${-r},${-r} l ${r},${-r} z`
      : `m ${r},0 h ${mid} a ${r} ${r} 0 0,1 ${r},${r} a ${r} ${r} 0 0,1 ${-r},${r} h ${-mid} a ${r} ${r} 0 0,1 ${-r},${-r} a ${r} ${r} 0 0,1 ${r},${-r} z`;
    d = { w, h, node: (x, y, key) => <g key={key} transform={`translate(${x},${y})`}><path d={path} fill={fill} stroke={stroke} />{drawItems(s.items, padL, h, 0, stroke).nodes}</g> };
  } else if (s.shape === 'define') {
    // procedures_definition: rounded hat holding the custom block prototype
    const ih = rowHeight(s.items), bodyH = Math.max(64, ih + 16), w = Math.max(120, 8 + rowWidth(s.items) + 8);
    const path = `m 0,20 a 20 20 0 0,1 20,-20 h ${w - 40} a 20 20 0 0,1 20,20 v ${bodyH - 24} a 4 4 0 0,1 -4,4 h ${-(w - 48)} ${NOTCH_R} h -8 a 4 4 0 0,1 -4,-4 z`;
    d = { w, h: bodyH, node: (x, y, key) => <g key={key} transform={`translate(${x},${y})`}><path d={path} fill={fill} stroke={stroke} />{drawItems(s.items, 8, bodyH, 0, stroke).nodes}</g> };
  } else if (s.shape === 'stack' || s.shape === 'hat') {
    const hat = s.shape === 'hat', ih = rowHeight(s.items), bodyH = Math.max(48, ih + 16), top = hat ? 16.5 : 0;
    const w = Math.max(hat ? 100 : 60, 8 + rowWidth(s.items) + (hat ? 8 : 4)); // RoboCode: 4px right padding on stack blocks
    const head = hat ? `m 0,16.5 c 25,-22 71,-22 96,0 h ${w - 100} a 4 4 0 0,1 4,4` : `m 0,4 a 4 4 0 0,1 4,-4 h 8 ${NOTCH} h ${w - 48} a 4 4 0 0,1 4,4`;
    const path = `${head} v ${bodyH - 8} a 4 4 0 0,1 -4,4 h ${-(w - (hat ? 52 : 48))} ${NOTCH_R} h -8 a 4 4 0 0,1 -4,-4 z`;
    d = { w, h: top + bodyH, node: (x, y, key) => <g key={key} transform={`translate(${x},${y})`}><path d={path} fill={fill} stroke={stroke} />{drawItems(s.items, 8, bodyH, top, stroke).nodes}</g> };
  } else {
    // C blocks (forever / repeat / repeat until / if-else) and My Block definitions
    const top = 0;
    const headH = Math.max(48, rowHeight(s.items) + 16);
    const labelW = s.ifStyle ? Math.max(...(s.rows ?? []).map(r => (r.label ? tw(r.label) : 0))) : 0;
    const innerX = s.ifStyle ? 8 + labelW + 8 : 16;
    const rows = (s.rows ?? []).map(r => ({ ...r, stack: stackOf(r.body), headH: r.head ? Math.max(48, rowHeight(r.head) + 16) : 32 }));
    const w = Math.max(160, 8 + rowWidth(s.items) + 8, innerX + 64, /* RoboCode: inner stacks never widen the C arm */ ...rows.map(r => r.head ? 8 + rowWidth(r.head) + 8 : 0));
    let y = headH, segs = '';
    const inner: ReactNode[] = [];
    rows.forEach((r, i) => {
      if (i > 0) { // arm between two rows: holds the "else if" header, if any
        const armH = r.head ? r.headH : 32;
        segs += ` H ${w - 4} a 4 4 0 0,1 4,4 v ${armH - 8} a 4 4 0 0,1 -4,4`;
        if (r.head) inner.push(<g key={`h${i}`}>{drawItems(r.head, 8, armH, y, stroke).nodes}</g>);
        y += armH;
      }
      const ih = Math.max(24, r.stack.h);
      segs += ` H ${innerX + 48} ${NOTCH_R} h -8 a 4 4 0 0,0 -4,4 v ${ih - 8} a 4 4 0 0,0 4,4 h 8 ${NOTCH}`;
      if (r.label) inner.push(<text key={`l${i}`} className="sb-text" x="8" y={y + 12} dominantBaseline="central">{r.label}</text>);
      inner.push(<g key={`b${i}`}>{r.stack.node(innerX, y)}</g>);
      y += ih;
    });
    const end = s.capBottom ? ` H ${w - 4} a 4 4 0 0,1 4,4 v 24 a 4 4 0 0,1 -4,4 h ${-(w - 8)} a 4 4 0 0,1 -4,-4 z`
      : ` H ${w - 4} a 4 4 0 0,1 4,4 v 24 a 4 4 0 0,1 -4,4 H 48 ${NOTCH_R} h -8 a 4 4 0 0,1 -4,-4 z`;
    const head = `m 0,4 a 4 4 0 0,1 4,-4 h 8 ${NOTCH} h ${w - 48} a 4 4 0 0,1 4,4 v ${headH - 8} a 4 4 0 0,1 -4,4`;
    const total = y + 32;
    d = { w, h: top + total, node: (x, yy, key) => <g key={key} transform={`translate(${x},${yy})`}>
      <g transform={`translate(0,${top})`}><path d={head + segs + end} fill={fill} stroke={stroke} />
        {drawItems(s.items, 8, headH, 0, stroke).nodes}{inner}</g>
    </g> };
  }
  cache.set(s, d); return d;
}

export function ScratchProgram({ program, platform }: { program: Op[]; platform: PlatformId }) {
  // Re-measure once the block font is ready (first paint may measure with the fallback font).
  const [, setFontsReady] = useState(0);
  useEffect(() => { let live = true; document.fonts?.load(FONT).then(() => document.fonts.ready).then(() => { if (live) setFontsReady(n => n + 1); }); return () => { live = false; }; }, []);
  const flat = program.flatMap(o => o.op === 'define' ? [o, ...o.body] : [o]);
  const parts = flat.map(o => layout(spec(platform, o)));
  // Top-level hats start a new script: leave a gap before them, like separate scripts in the editor.
  let y = 0; const placed = parts.map((d, i) => { const gap = i > 0 && (flat[i].op === 'start' || flat[i].op === 'define') ? 28 : 0; y += gap; const at = y; y += d.h; return { d, at }; });
  const w = Math.max(...parts.map(d => d.w)) + 4, h = y + 4;
  return <svg className="sb" viewBox={`-2 -2 ${w} ${h}`} width={w} height={h} role="img" aria-label="Chương trình khối lệnh như trong RoboCode" xmlns="http://www.w3.org/2000/svg">
    {placed.map(({ d, at }, i) => d.node(0, at, i))}
  </svg>;
}

// ---------- command reference (lesson page "Câu lệnh trên …" table) ----------
const rep = (cat: Cat, items: Item[]): Spec => ({ shape: 'reporter', cat, items });
function conceptSpecs(p: PlatformId, concept: string): Spec[] {
  const lego = p === 'lego', iq = p === 'vexiq', s = (o: Op) => spec(p, o), c = (x: Cond) => condSpec(p, x);
  switch (concept) {
    case 'Bắt đầu chương trình': return [s({ op: 'start' })];
    case 'Đi thẳng': return [s({ op: 'drive', cm: 20 })];
    case 'Rẽ / quay': return [s({ op: 'turn', dir: 'right', deg: 90 }), s({ op: 'heading', deg: 90 })];
    case 'Vòng lặp': return [s({ op: 'repeat', n: lego ? 4 : 10, body: [] }), s({ op: 'forever', body: [] }), s({ op: 'until', cond: { t: 'near', cm: 10 }, body: [] })];
    case 'Điều kiện': return [s({ op: 'if', cond: { t: 'dark', side: 'left' }, body: [], else: [] })];
    case 'Cảm biến màu': return lego ? [c({ t: 'color', color: 'red' }), rep('sensing', [D('C'), L('reflection')])]
      : [c({ t: 'dark', side: 'left' }), rep('sensing', [L(iq ? RC.vex_iq_optical_brightness ?? 'Optical brightness in %' : RC.vex_eye_brightness ?? 'eye brightness in %')])];
    case 'Khoảng cách': return lego ? [rep('sensing', [D('F'), L('distance in'), D('cm')]), c({ t: 'near', cm: 10 })]
      : [rep('sensing', [L(iq ? RC.vex_iq_distance_object ?? 'Distance object distance in mm' : RC.vex_distance ?? 'distance in mm')]),
        { shape: 'boolean', cat: 'sensing', items: [L(iq ? RC.vex_iq_distance_found ?? 'Distance found an object?' : RC.vex_distance_found ?? 'distance found an object?')] }];
    case 'Gắp vật': return [s({ op: 'magnet', on: true })];
    case 'Đợi / thời gian': return [s({ op: 'wait', s: 1 }), ...(lego ? [] : [s({ op: 'waitUntil', cond: { t: 'near', cm: 10 } })]), rep('sensing', [L(lego ? 'timer' : RC.vex_timer ?? 'timer in seconds')])];
  }
  return [];
}

/** The blocks for one concept row, each drawn as RoboCode draws it. */
export function CommandBlocks({ concept, platform }: { concept: string; platform: PlatformId }) {
  const [, setFontsReady] = useState(0);
  useEffect(() => { let live = true; document.fonts?.load(FONT).then(() => document.fonts.ready).then(() => { if (live) setFontsReady(n => n + 1); }); return () => { live = false; }; }, []);
  return <span className="sb-row">{conceptSpecs(platform, concept).map((sp, i) => {
    const d = layout(sp), w = d.w + 4, h = d.h + 4;
    return <svg key={i} className="sb-cmd" viewBox={`-2 -2 ${w} ${h}`} width={w} height={h} role="img" aria-label={concept} xmlns="http://www.w3.org/2000/svg">{d.node(0, 0)}</svg>;
  })}</span>;
}

// Electronics lessons share RoboCode templates and the same nested SVG layout as the slides.
export function DeviceProgram({lesson,parameter,device,amount,unit}:{lesson:number;parameter:ReactNode;device:ReactNode;amount:ReactNode;unit:ReactNode}){
 const edit=(control:ReactNode,width:number):Item=>({t:'editor',control,width});
 const [,ready]=useState(false);
 useEffect(()=>{let live=true;document.fonts.ready.then(()=>{if(live)ready(true)});return()=>{live=false}},[]);
 function block(shape:'stack'|'boolean',cat:Cat,key:string,...args:Item[]):Spec{
  if(!RC[key])throw new Error('Missing RoboCode block '+key);
  return {shape,cat,items:tpl(key,'',args)};
 }
 const list:Spec[]=[spec('vexgo',{op:'start'})];
 if(lesson===0)list.push(block('stack','motion','robot_spin_motor_for',edit(device,102),edit(parameter,110),edit(amount,79),edit(unit,112)));
 if(lesson===1||lesson===2){
  const input=lesson===1?block('boolean','sensing','vex_eye_detects',edit(parameter,100)):block('boolean','sensing','robot_led_bumper_pressed',edit(device,116));
  list.push(block('stack','control','vex_wait_until',K(input)));
  if(lesson===2)list.push(block('stack','looks','robot_set_led_bumper',edit(device,116),edit(parameter,100)));
 }
 if(lesson===3)list.push(block('stack','magnet','vex_energize_magnet',edit(parameter,100)));
 const rows=list.map(layout);
 let y=0;
 const nodes=rows.map((r,i)=>{const node=r.node(0,y,i);y+=r.h;return node});
 const w=Math.max(...rows.map(r=>r.w))+6;
 return <svg className="sb" viewBox={'-2 -2 '+w+' '+(y+8)} width={w} role="group" aria-label="Chương trình RoboCode">{nodes}</svg>
}
