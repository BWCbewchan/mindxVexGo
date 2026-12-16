// Countdown slide element: black rectangle, big white digits (like a classroom timer video).
// Clocks are shared by name + length, so the same activity keeps counting across slides.
// A single module-level engine drives every running clock: ticks / beeps / calm music while running,
// the end sound at zero, even when the teacher has moved to a slide without the clock.
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Item } from "./deck";

export type Sound = "bell" | "beep" | "gong" | "none";
export type Ambient = "none" | "tick" | "last10" | "calm";
export type CountdownSpec = { name: string; seconds: number; sound?: Sound; running?: Ambient; volume?: number; label?: boolean };
export const SOUNDS: [Sound, string][] = [["bell", "Chuông"], ["beep", "Bíp bíp"], ["gong", "Cồng"], ["none", "Tắt tiếng"]];
export const AMBIENTS: [Ambient, string][] = [["none", "Im lặng"], ["tick", "Tích tắc mỗi giây"], ["last10", "Bíp 10 giây cuối"], ["calm", "Nhạc nền nhẹ"]];

type Clock = { until: number; left: number; rang?: boolean; spec: CountdownSpec; last?: number };
const clocks = new Map<string, Clock>();
const listeners = new Set<() => void>();
let version = 0, muted = false;
const emit = () => { version++; listeners.forEach((f) => f()); };
const keyOf = (c: CountdownSpec) => c.name + "-" + c.seconds;
function read(c: CountdownSpec): Clock {
  return clocks.get(keyOf(c)) || { until: 0, left: c.seconds * 1000, spec: c };
}
function write(c: CountdownSpec, v: Omit<Clock, "spec">) { clocks.set(keyOf(c), { ...v, spec: c }); if (v.until) start(); emit(); }
export function remaining(c: CountdownSpec, now = Date.now()) {
  const k = read(c);
  return k.until ? Math.max(0, k.until - now) : k.left;
}
export const toggle = (c: CountdownSpec) => {
  const k = read(c), left = remaining(c);
  audio()?.resume();
  if (k.until) write(c, { until: 0, left });
  else if (left > 0) write(c, { until: Date.now() + left, left });
};
export const reset = (c: CountdownSpec) => write(c, { until: 0, left: c.seconds * 1000 });
/** Change the time while presenting (keeps running/paused state). */
export function setLeft(c: CountdownSpec, ms: number) {
  const k = read(c), left = Math.max(0, Math.min(36000_000, ms));
  write(c, { until: k.until && left ? Date.now() + left : 0, left });
}
export const isMuted = () => muted;
export const toggleMute = () => { muted = !muted; if (muted) music(false); emit(); };

export function format(ms: number) {
  const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return h ? h + ":" + two(m) + ":" + two(r) : two(m) + ":" + two(r);
}
/** "25", "7:30", "1:00:00" → milliseconds (plain number = minutes). */
export function parseTime(text: string) {
  const p = text.trim().replace(/[.,\s]+/g, ":").split(":").filter(Boolean).map(Number);
  if (!p.length || p.some((n) => !Number.isFinite(n) || n < 0)) return NaN;
  const s = p.length === 1 ? p[0] * 60 : p.length === 2 ? p[0] * 60 + p[1] : p[0] * 3600 + p[1] * 60 + p[2];
  return Math.round(s) * 1000;
}

// ---------- audio ----------
let ctx: AudioContext | undefined;
function audio() {
  if (typeof window === "undefined") return;
  const A = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!A) return;
  return (ctx ??= new A());
}
function tone(freq: number, start: number, dur: number, type: OscillatorType, peak: number) {
  const a = audio(); if (!a) return;
  const t0 = a.currentTime + start, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.05);
}
/** End-of-time sound. */
export function ring(sound: Sound = "bell", volume = 0.7) {
  if (sound === "none") return;
  audio()?.resume();
  const v = volume;
  if (sound === "bell") for (let k = 0; k < 3; k++) { tone(880, k * 0.9, 1.6, "sine", 0.5 * v); tone(1760, k * 0.9, 0.9, "sine", 0.18 * v); tone(2640, k * 0.9, 0.5, "sine", 0.08 * v); }
  if (sound === "beep") for (let k = 0; k < 4; k++) tone(1000, k * 0.32, 0.18, "square", 0.18 * v);
  if (sound === "gong") { tone(196, 0, 4, "sine", 0.6 * v); tone(294, 0, 3, "sine", 0.25 * v); tone(523, 0, 1.6, "triangle", 0.12 * v); }
}
/** One running-sound event for second `sec` left (also used by "Nghe thử"). */
export function pulse(kind: Ambient, sec: number, volume = 0.7) {
  audio()?.resume();
  const v = volume;
  if (kind === "tick") tone(sec % 2 ? 1900 : 1500, 0, 0.05, "square", 0.05 * v);
  if ((kind === "last10" || kind === "tick" || kind === "calm") && sec <= 10 && sec > 0) tone(sec <= 3 ? 1320 : 990, 0, 0.16, "sine", 0.32 * v);
}
// Calm background music: soft pentatonic notes on a slow pulse.
let musicTimer = 0, step = 0, musicVol = 0.7;
const SCALE = [392, 440, 523.25, 587.33, 659.25, 783.99];
function music(on: boolean, volume = 0.7) {
  musicVol = volume;
  if (!on) { clearInterval(musicTimer); musicTimer = 0; return; }
  if (musicTimer) return;
  audio()?.resume();
  musicTimer = window.setInterval(() => {
    const n = SCALE[(step * 3 + (step >> 2)) % SCALE.length];
    tone(n, 0, 1.8, "sine", 0.07 * musicVol);
    if (step % 4 === 0) tone(n / 2, 0, 2.6, "triangle", 0.05 * musicVol);
    step++;
  }, 600);
}
let engine = 0;
function start() {
  if (engine || typeof window === "undefined") return;
  engine = window.setInterval(() => {
    const now = Date.now();
    let running = 0, calm: Clock | undefined;
    for (const [key, k] of clocks) {
      if (!k.until) continue;
      running++;
      const left = Math.max(0, k.until - now), sec = Math.ceil(left / 1000), vol = k.spec.volume ?? 0.7;
      if (!left) {
        clocks.set(key, { until: 0, left: 0, rang: true, spec: k.spec });
        if (!muted) ring(k.spec.sound, vol);
        emit(); continue;
      }
      if (k.last !== sec) { k.last = sec; if (!muted) pulse(k.spec.running || "none", sec, vol); }
      if (k.spec.running === "calm") calm = k;
    }
    music(!!calm && !muted, calm?.spec.volume ?? 0.7);
    if (!running) { clearInterval(engine); engine = 0; music(false); }
  }, 100);
}

function useNow(running: boolean) {
  const [now, N] = useState(Date.now);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => N(Date.now()), 200);
    return () => clearInterval(t);
  }, [running]);
  return now;
}

/** live = presentation: click to start/pause; hover bar to change time, reset, mute. Editor shows the full time. */
export default function Countdown({ item, live }: { item: Item; live: boolean }) {
  const c = item.countdown!;
  useSyncExternalStore((f) => (listeners.add(f), () => listeners.delete(f)), () => version, () => 0);
  const k = read(c), running = live && !!k.until;
  const now = useNow(running);
  const left = live ? remaining(c, now) : c.seconds * 1000;
  const text = format(left), done = live && left === 0, warn = live && left > 0 && left <= 60000;
  const stop = (f: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); f(); };
  const [edit, E] = useState<string | null>(null), [bad, B] = useState(false);
  const open = () => { B(false); E(format(remaining(c))); };
  const apply = () => {
    if (edit === null) return;
    const ms = parseTime(edit);
    if (!Number.isFinite(ms)) { B(true); return; }
    setLeft(c, ms); E(null);
  };
  return (
    <div
      className={"cd" + (running ? " cd-run" : "") + (warn ? " cd-warn" : "") + (done ? " cd-done" : "") + (edit !== null ? " cd-edit" : "")}
      onClick={live ? (e) => { e.stopPropagation(); if (edit !== null) return; if (done) reset(c); else toggle(c); } : undefined}
      onDoubleClick={live ? (e) => { e.stopPropagation(); open(); } : undefined}
      title={live ? (running ? "Bấm để tạm dừng" : "Bấm để chạy") : undefined}
    >
      {c.label !== false && <small className="cd-name">{c.name}</small>}
      {edit !== null ? (
        <input
          className={"cd-input" + (bad ? " cd-bad" : "")}
          autoFocus
          aria-label="Thời gian còn lại"
          value={edit}
          size={Math.max(4, edit.length)}
          onFocus={(e) => e.target.select()}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => { B(false); E(e.target.value); }}
          onBlur={apply}
          onKeyDown={(e) => {
            e.stopPropagation(); e.nativeEvent.stopImmediatePropagation();
            if (e.key === "Enter") apply();
            if (e.key === "Escape") E(null);
          }}
          style={{ fontSize: `min(${edit.length > 5 ? 54 : 66}cqh, ${edit.length > 5 ? 23 : 31}cqw)` }}
        />
      ) : (
        <b style={{ fontSize: `min(${text.length > 5 ? 54 : 66}cqh, ${text.length > 5 ? 23 : 31}cqw)` }}>{text}</b>
      )}
      {live && <small className="cd-hint">{edit !== null ? (bad ? "Gõ 10 · 7:30 · 1:00:00" : "Enter để lưu · Esc để hủy") : done ? "Hết giờ · bấm để đặt lại" : running ? "❚❚" : left === c.seconds * 1000 ? "▶ Bấm để chạy" : "▶ Tiếp tục"}</small>}
      {live && edit === null && (
        <nav className="cd-bar" onClick={(e) => e.stopPropagation()}>
          <button title="Bớt 1 phút" onClick={stop(() => setLeft(c, remaining(c) - 60000))}>−1′</button>
          <button title="Thêm 1 phút" onClick={stop(() => setLeft(c, remaining(c) + 60000))}>+1′</button>
          <button title="Sửa thời gian ngay trên đồng hồ (hoặc bấm đúp vào số)" onClick={stop(open)}>✎</button>
          <button title="Đặt lại" onClick={stop(() => reset(c))}>↺</button>
          <button title={muted ? "Bật âm thanh" : "Tắt âm thanh"} onClick={stop(toggleMute)}>{muted ? "🔇" : "🔊"}</button>
        </nav>
      )}
    </div>
  );
}
