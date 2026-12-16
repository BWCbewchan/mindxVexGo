// Lesson Spec → Deck. AI writes the short spec; layouts below place every item.
// Pure TypeScript: no DOM, no runtime imports, so Node (type stripping) and the browser can both run it.
import type { Deck, Item, Page } from "./deck";

/** A visual reference. Kinds:
 *  cad:228-3010 / cad:wind  – rotatable CAD (needs a preview asset)
 *  part:228-2677            – kit part preview picture
 *  icon:mdi/fan · icon:tabler/wind · icon:emoji/robot – slide-kit icon (recoloured)
 *  vector:Đồng hồ           – Slide Studio vector artwork (recoloured)
 *  file:name.png            – lesson asset in content/slides/<slug>/assets
 */
export type Ref = string;
export type Asset = { image: string; ratio: number; cad?: string; vector?: string; name?: string };
export type Resolve = (ref: Ref, color: string) => Asset | undefined;
export type Media = Ref | { ref?: Ref; cad?: string; video?: string; poster?: Ref; name?: string; youtube?: string };
export type Point = { title: string; text?: string; icon?: Ref; media?: Media };

type Base = { section?: string; time?: string; title: string; notes?: string; timer?: { name: string; minutes: number; seconds?: number; sound?: "bell" | "beep" | "gong" | "none"; running?: "none" | "tick" | "last10" | "calm"; volume?: number }; demo?: boolean };
export type Slide = Base &
  (
    | { layout: "cover" | "closing"; tag?: string; accent?: string; subtitle?: string; hero?: Media; footer?: string }
    | { layout: "video"; media: Media; label?: string; question: string; follow?: string }
    | { layout: "cards"; cards: Point[] }
    | { layout: "steps"; steps: Point[]; media?: Media; caption?: string }
    | { layout: "task"; lab: number; criteria: Point[]; media?: Media; button?: string; challenge?: string }
    | { layout: "answer"; lab: number; blocks: Media; result: Point; media?: Media; challenge?: string }
    | { layout: "media"; media: Media; points: Point[]; caption?: string }
    | { layout: "checklist"; checks: string[]; media?: Media; caption?: string }
    | { layout: "recap"; points: Point[] }
  );
export type Section = { label: string; color: string; icon?: Ref };
export type LessonSpec = { title: string; logo?: Ref; logoOnDark?: Ref; kit?: string; duration?: string; sections: Record<string, Section>; slides: Slide[] };
export type Issue = { slide: number; level: "error" | "warn"; msg: string };

export const W = 1280, H = 720;
export const C = { navy: "#142849", ink: "#221A41", paper: "#F6F8FE", line: "#DCE2F3", idle: "#D9E0ED", yellow: "#FFD459", mint: "#B5EBDD", mintInk: "#89E4D2", white: "#FFFFFF", red: "#CF193A" };
const TINT: Record<string, string> = {};
/** Light tint of a section colour for panels (mix with white). */
export function tint(hex: string, k = 0.86) {
  if (TINT[hex + k]) return TINT[hex + k];
  const n = parseInt(hex.slice(1, 7), 16), ch = [16, 8, 0].map((s) => (n >> s) & 255);
  return (TINT[hex + k] = "#" + ch.map((v) => Math.round(v + (255 - v) * k).toString(16).padStart(2, "0")).join("").toUpperCase());
}

/** Rough Vietnamese text fit: average glyph ≈ 0.53em, line-height 1.12. Returns the size that fits (≥ 70% of wanted). */
export function fit(text: string, w: number, h: number, size: number) {
  const lines = (s: number) => text.split("\n").reduce((n, p) => n + Math.max(1, Math.ceil((p.length * s * 0.53) / w)), 0);
  let s = size;
  while (s > size * 0.7 && lines(s) * s * 1.12 > h) s -= 1;
  return { size: s, ok: lines(s) * s * 1.12 <= h };
}

export function compose(spec: LessonSpec, resolve: Resolve): { deck: Deck; issues: Issue[] } {
  const issues: Issue[] = [];
  const order = Object.keys(spec.sections);
  const pages = spec.slides.map((s, idx) => {
    const n = idx + 1;
    const warn = (msg: string, level: Issue["level"] = "warn") => issues.push({ slide: n, level, msg });
    const sec = s.section ? spec.sections[s.section] : undefined;
    if (s.section && !sec) warn("section không tồn tại: " + s.section, "error");
    const color = sec?.color || C.navy;
    const items: Item[] = [];
    const add = (i: Item) => (items.push(i), i);
    const box = (x: number, y: number, w: number, h: number, fill: string, shape: "round" | "circle" | "" = "round") =>
      add({ x, y, w, h, fill, ...(shape === "round" ? { round: true } : shape === "circle" ? { circle: true } : { round: false }) });
    const text = (t: string, x: number, y: number, w: number, h: number, size: number, o: Partial<Item> = {}) => {
      const f = fit(t, w, h, size);
      if (!f.ok) warn(`chữ dài quá khung (${size}px): "${t.slice(0, 40)}…"`);
      return add({ text: t, x, y, w, h, size: f.size, bold: false, color: C.ink, align: "left", ...o });
    };
    const asset = (ref: Ref | undefined, tone = color) => {
      if (!ref) return undefined;
      const a = resolve(ref, tone);
      if (!a) warn("không tìm thấy thành phần " + ref, "error");
      return a;
    };
    /** Place media inside a box keeping aspect ratio (images stretch in Studio). */
    const place = (m: Media | undefined, x: number, y: number, w: number, h: number, tone = color) => {
      if (!m) return;
      const o = typeof m === "string" ? { ref: m } : m;
      const a = asset(o.ref || o.poster, tone);
      if (!a) return;
      let pw = w, ph = w / a.ratio;
      if (ph > h) (ph = h), (pw = h * a.ratio);
      return add({ x: x + (w - pw) / 2, y: y + (h - ph) / 2, w: pw, h: ph, image: a.image, ...((o.cad || a.cad) ? { cad: o.cad || a.cad } : {}), ...(a.vector ? { vector: a.vector } : {}), ...(o.video ? { video: o.video } : {}), ...(o.youtube ? { youtube: o.youtube } : {}), ...((o.name || a.name) ? { name: o.name || a.name } : {}) });
    };
    const icon = (ref: Ref | undefined, x: number, y: number, d: number, ring: string, tone = C.white) => {
      if (!ref) return;
      box(x, y, d, d, ring, "circle");
      place(ref, x + d * 0.2, y + d * 0.2, d * 0.6, d * 0.6, tone);
    };
    const badge = (label: string, x: number, y: number, w: number, fill: string, ink: string, h = 46, size = 22) => {
      box(x, y, w, h, fill);
      text(label, x, y, w, h, size, { bold: true, color: ink, align: "center", middle: true });
    };
    if (s.title.length > 48) warn("tiêu đề dài " + s.title.length + " ký tự, nên ≤ 48");

    // ---------- cover / closing ----------
    if (s.layout === "cover" || s.layout === "closing") {
      const accent = s.layout === "cover" ? C.red : C.yellow;
      box(0, 0, 19, H, accent, "");
      box(647, 83, 558, 558, C.mint, "circle");
      box(694, 130, 464, 464, "#EFFBFC", "circle");
      box(654, 120, 52, 52, C.yellow, "circle");
      box(1132, 551, 68, 68, accent, "circle");
      place(s.hero, 702, 120, 443, 470, color);
      place("vector:Lấp lánh", 540, 170, 110, 55, C.yellow);
      if (s.tag) { box(64, 111, 400, 52, C.yellow); text(s.tag, 64, 111, 400, 52, 22, { bold: true, color: C.navy, align: "center", middle: true }); place("vector:Nét cọ", 420, 92, 90, 45, C.mintInk); }
      const big = s.layout === "cover" ? 82 : 64;
      text(s.title, 62, 200, 600, big * 1.35, big, { bold: true, color: C.white });
      if (s.accent) text(s.accent, 62, 200 + big * 1.2, 600, big * 1.35, big, { bold: true, color: C.mintInk });
      place("vector:Đường sóng", 66, 200 + big * 2.6, 200, 40, C.yellow);
      if (s.subtitle) text(s.subtitle, 67, 450, 570, 120, 32, { color: C.white });
      const foot = s.footer || [spec.kit, spec.duration].filter(Boolean).join("     /     ");
      if (foot) text(foot, 67, 611, 520, 51, 25, { bold: true, color: C.white });
      if (spec.logoOnDark || spec.logo) place(spec.logoOnDark || spec.logo, 1073, 40, 149, 63);
      return finish({ bg: C.navy, items });
    }

    // ---------- chrome for content pages ----------
    // Timer pages: black countdown element top-right (replaces the logo there); otherwise the logo.
    if (s.timer) add({ x: 1004, y: 16, w: 218, h: 104, round: true, countdown: { name: s.timer.name, seconds: s.timer.seconds ?? s.timer.minutes * 60, sound: s.timer.sound || "bell", running: s.timer.running || "last10", ...(s.timer.volume !== undefined ? { volume: s.timer.volume } : {}) } });
    else if (spec.logo) place(spec.logo, 1073, 40, 149, 63);
    box(0, 0, 15, H, color, "");
    icon(sec?.icon, 58, 16, 40, color);
    if (sec) text(sec.label, sec.icon ? 108 : 59, 19, 560, 36, 21, { bold: true, color });
    text(s.title, 58, 58, s.timer ? 930 : 995, 72, 44, { bold: true, color: C.navy });
    box(54, 648, 1172, 3, C.line, "");
    if (s.time) text(s.time, 59, 664, 300, 36, 20, { bold: true, color: C.navy });
    const at = order.indexOf(s.section || "");
    order.forEach((_, k) => box(470 + k * 71, 673, 60, 9, k <= at ? color : C.idle, ""));
    badge(String(n).padStart(2, "0") + " / " + String(spec.slides.length).padStart(2, "0"), 1083, 661, 143, C.navy, C.white, 43, 22);
    const top = 140, bottom = 632;

    if (s.layout === "video") {
      box(54, top + 6, 786, 446, C.navy);
      place(s.media, 54, top + 8, 786, 442);
      box(860, top + 6, 366, 446, C.navy);
      badge(s.label || "XEM VÀ TÌM", 884, top + 30, 220, C.yellow, C.navy);
      text(s.question, 887, top + 100, 315, 150, 32, { bold: true, color: C.white });
      if (s.follow) text(s.follow, 887, top + 262, 315, 120, 26, { color: C.mint });
      place("vector:Dấu hỏi", 1110, top + 380, 100, 58, C.yellow);
    } else if (s.layout === "cards") {
      const k = s.cards.length, gap = 18, cw = (1172 - gap * (k - 1)) / k;
      if (k < 2 || k > 4) warn("cards nên có 2–4 thẻ", "error");
      s.cards.forEach((c, i) => {
        const x = 54 + i * (cw + gap), tone = palette(spec, i, color);
        box(x, top + 2, cw, 470, C.white);
        box(x, top + 2, cw, 14, tone, "");
        box(x + 14, top + 26, cw - 28, 250, tint(tone, 0.9));
        if (c.media) place(c.media, x + 24, top + 36, cw - 48, 230, tone);
        else if (c.icon) place(c.icon, x + cw / 2 - 85, top + 66, 170, 170, tone);
        box(x + 18, top + 292, 48, 48, tone, "circle");
        text(String(i + 1), x + 18, top + 292, 48, 48, 24, { bold: true, color: C.white, align: "center", middle: true });
        text(c.title, x + 76, top + 290, cw - 94, 52, k > 3 ? 27 : 30, { bold: true, color: C.navy, middle: true });
        if (c.text) text(c.text, x + 22, top + 354, cw - 44, 112, k > 3 ? 24 : 26, { align: "left" });
      });
    } else if (s.layout === "steps" || s.layout === "media" || s.layout === "checklist") {
      const wide = s.layout === "media";
      const lw = wide ? 470 : 640, rx = 54 + lw + 22, rw = 1226 - rx;
      const rows: Point[] = s.layout === "checklist" ? s.checks.map((t) => ({ title: t, icon: "icon:mdi/check-circle" })) : s.layout === "steps" ? s.steps : s.points;
      const k = rows.length, gap = 14, rh = Math.min(150, (bottom - top - gap * (k - 1)) / k);
      if (k < 1 || k > 5) warn("nên có 1–5 dòng", "error");
      rows.forEach((r, i) => {
        const y = top + i * (rh + gap), tone = s.layout === "steps" ? color : palette(spec, i, color);
        box(54, y, lw, rh, C.white);
        box(54, y, 9, rh, tone, "");
        const d = Math.min(56, rh - 24);
        if (s.layout === "steps") {
          box(78, y + (rh - d) / 2, d, d, tone, "circle");
          text(String(i + 1), 78, y + (rh - d) / 2, d, d, d * 0.48, { bold: true, color: C.white, align: "center", middle: true });
        } else icon(r.icon || "icon:mdi/star-four-points", 78, y + (rh - d) / 2, d, tint(tone, 0.82), tone);
        const tx = 78 + d + 18, tw = lw - (tx - 54) - 18;
        if (r.text) {
          text(r.title, tx, y + rh / 2 - 40, tw, 38, 27, { bold: true, color: tone });
          text(r.text, tx, y + rh / 2 + 2, tw, rh / 2 - 8, 24);
        } else text(r.title, tx, y, tw, rh, 26, { bold: s.layout !== "checklist", color: C.ink, middle: true });
      });
      box(rx, top, rw, bottom - top, tint(color, 0.88));
      place("vector:Lưới chấm", rx + rw - 150, top + 12, 130, 65, tint(color, 0.6));
      const cap = s.caption;
      place(s.media, rx + 18, top + 22, rw - 36, bottom - top - (cap ? 120 : 44));
      if (cap) badge(cap, rx + 28, bottom - 82, rw - 56, C.navy, C.white, 60, 24);
    } else if (s.layout === "task") {
      const tone = color;
      badge("NHIỆM VỤ " + s.lab, 54, top - 2, 210, C.yellow, C.navy, 42, 20);
      place("vector:Cờ về đích", 270, top - 6, 90, 48, tone);
      const k = s.criteria.length, gap = 14, y0 = top + 54, rh = Math.min(140, (bottom - y0 - gap * (k - 1)) / k);
      s.criteria.forEach((r, i) => {
        const y = y0 + i * (rh + gap), t = palette(spec, i, tone);
        box(54, y, 648, rh, C.white);
        box(54, y, 9, rh, t, "");
        icon(r.icon || "icon:mdi/target", 80, y + (rh - 54) / 2, 54, tint(t, 0.82), t);
        text(r.title, 152, y + rh / 2 - 40, 530, 38, 27, { bold: true, color: t });
        if (r.text) text(r.text, 152, y + rh / 2 + 2, 530, rh / 2 - 8, 24);
      });
      box(726, top - 6, 500, bottom - top + 6, tint(tone, 0.88));
      place(s.media, 744, top + 14, 464, 370);
      badge(s.button || "LẬP TRÌNH VÀ CHẠY 3D", 756, bottom - 82, 440, C.navy, C.white, 60, 24);
      if(s.challenge?.startsWith("semib02-"))items[items.length-1].labLaunch=true;
      if (!spec.slides[idx + 1] || spec.slides[idx + 1].layout !== "answer" || (spec.slides[idx + 1] as { lab?: number }).lab !== s.lab)
        warn("nhiệm vụ " + s.lab + " phải có trang answer cùng lab ngay sau", "error");
    } else if (s.layout === "answer") {
      badge("ĐÁP ÁN " + s.lab, 54, top - 2, 190, "#2E9E6B", C.white, 42, 20);
      box(54, top + 52, 580, bottom - top - 52, C.white);
      place(s.blocks, 74, top + 66, 540, bottom - top - 80);
      box(656, top - 6, 570, bottom - top + 6, "#DFF3EF");
      place("vector:Đáp án đúng", 1110, top + 6, 100, 50, "#2E9E6B");
      place(s.media || s.result.media, 690, top + 20, 400, 250);
      text(s.result.title, 676, top + 290, 530, 60, 34, { bold: true, color: "#500CBC", align: "center" });
      if (s.result.text) text(s.result.text, 676, top + 356, 530, 120, 27, { align: "center" });
    } else if (s.layout === "recap") {
      const k = s.points.length, cols = k > 3 ? 2 : k, rowsN = Math.ceil(k / cols), gap = 18;
      const cw = (1172 - gap * (cols - 1)) / cols, ch = (bottom - top - gap * (rowsN - 1)) / rowsN;
      s.points.forEach((p, i) => {
        const x = 54 + (i % cols) * (cw + gap), y = top + Math.floor(i / cols) * (ch + gap), t = palette(spec, i, color);
        box(x, y, cw, ch, C.white);
        box(x, y, cw, 12, t, "");
        const d = Math.min(96, ch - 60);
        icon(p.icon || "icon:mdi/lightbulb", x + 24, y + 34, d, tint(t, 0.82), t);
        text(p.title, x + 40 + d, y + 34, cw - d - 64, d, 30, { bold: true, color: C.navy, middle: true });
        if (p.text) text(p.text, x + 24, y + 48 + d, cw - 48, ch - d - 64, 24);
      });
    }
    return finish({ bg: C.paper, items });
    function finish(page: Page) {
    if (s.layout === "task") page.lab = { id: s.lab, solution: false, ...(s.challenge ? { challenge: s.challenge } : {}) };
    if (s.layout === "answer") page.lab = { id: s.lab, solution: true, ...(s.challenge ? { challenge: s.challenge } : {}) };
    if (s.demo) page.demo = true;
    if (s.notes) page.notes = s.notes;
    return page;
    }
  });
  return { deck: { title: spec.title, pages }, issues };
}

/** Rotate through section colours so neighbouring cards differ but stay on-palette. */
function palette(spec: LessonSpec, i: number, first: string) {
  const all = [first, ...Object.values(spec.sections).map((s) => s.color).filter((c) => c !== first)];
  return all[i % all.length];
}
