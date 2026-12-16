#!/usr/bin/env node
// Slide Studio authoring CLI for AI agents and teachers.
//   node --experimental-strip-types scripts/slides.mjs <command> <lesson-dir> [options]
// Commands:
//   extract <package.mindx|deck.json> <dir>   pull unique pictures into <dir>/assets, write a compact outline
//   build   <dir>                             spec.json → out/deck.json (+ issues; exit 1 on errors)
//   render  <dir> [--pages 3,5]               out/slide-NN.png, out/sheet.png, overflow check
//   push    <dir> --slug semib-01 [--dry]     publish to the shared deck (revision-checked)
//   icons   <query>                           search the component kit (icons, vectors, VEX parts)
//   blocks  <dir>                             programs.json → assets/blocks-<name>.png (real VEXcode IQ blocks; dev server must run)
//   shots   <dir> <key> [--views iso,front,side,top,back]  still renders of a 3D key → assets/cad-<key>.png, <key>-<view>.png
//   pack    <dir> --slug X [--folder semiB]   new shared deck: out/lesson.mindx + out/register.sql (admin runs it once)
//   fill    <dir>                             upload out/lesson.mindx into the slot register.sql created
//   bake    [key …]                           pre-bake fast 3D packs → public/slides/cad/<key>.cadp (dev server must run; default: every cad key in content/slides/*/spec.json)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { compose } from "../app/challenges/slides/compose.ts";
import { vectors, vectorImage } from "../app/challenges/slides/vectors.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const [cmd, ...args] = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf("--" + name); return i < 0 ? undefined : args[i + 1]; };
const die = (msg) => { console.error("✗ " + msg); process.exit(1); };

// ---------- helpers ----------
function env() {
  const file = path.join(ROOT, ".env.local");
  const out = { ...process.env };
  if (fs.existsSync(file))
    for (const l of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/.exec(l);
      if (m && !out[m[1]]) out[m[1]] = m[2];
    }
  return out;
}
async function api(p, body) {
  const e = env(), base = e.NEXT_PUBLIC_ROBOTICS_SUPABASE_URL, key = e.NEXT_PUBLIC_ROBOTICS_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) die("thiếu NEXT_PUBLIC_ROBOTICS_SUPABASE_URL / _PUBLISHABLE_KEY trong .env.local");
  const r = await fetch(base + "/rest/v1/" + p, { method: body ? "POST" : "GET", headers: { apikey: key, ...(e.SLIDE_STUDIO_ACCESS_TOKEN ? { Authorization: "Bearer " + e.SLIDE_STUDIO_ACCESS_TOKEN } : {}), "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  if (!r.ok) die(p + " → HTTP " + r.status + " " + (await r.text()).slice(0, 200));
  return r.json();
}
async function loadPackage(file) {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  return JSON.parse(await zip.file("lesson.json").async("string")).deck;
}
async function shared(slug) {
  const [row] = await api("robotics_slide_catalog?select=*&slug=eq." + encodeURIComponent(slug));
  if (!row) die("không có bài dùng chung " + slug);
  const data = await api("rpc/robotics_slide_read", { ticket: row.ticket });
  const tmp = path.join(ROOT, "tmp", "pkg-" + row.ticket.slice(0, 12) + ".mindx");
  fs.mkdirSync(path.dirname(tmp), { recursive: true });
  fs.writeFileSync(tmp, Buffer.from(data, "base64"));
  return { row, base: await loadPackage(tmp) };
}
const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml" };
function ratioOf(buf, ext) {
  if (ext === ".png") return buf.readUInt32BE(16) / buf.readUInt32BE(20);
  if (ext === ".svg") {
    const s = buf.toString("utf8"), vb = /viewBox="[\d.\s-]*?([\d.]+)\s+([\d.]+)"/.exec(s);
    return vb ? +vb[1] / +vb[2] : 1;
  }
  if (ext === ".jpg" || ext === ".jpeg") {
    for (let i = 2; i < buf.length; ) {
      const m = buf[i + 1], len = buf.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xc3) return buf.readUInt16BE(i + 7) / buf.readUInt16BE(i + 5);
      i += 2 + len;
    }
  }
  if (ext === ".webp" && buf.toString("ascii", 12, 16) === "VP8X") return (1 + buf.readUIntLE(24, 3)) / (1 + buf.readUIntLE(27, 3));
  return 16 / 9;
}
const fileAsset = (f, extra = {}) => {
  const buf = fs.readFileSync(f), ext = path.extname(f).toLowerCase();
  return { image: "data:" + (MIME[ext] || "image/png") + ";base64," + buf.toString("base64"), ratio: ratioOf(buf, ext), ...extra };
};
let KIT;
function kit() {
  return (KIT ??= JSON.parse(fs.readFileSync(path.join(ROOT, "public/slide-kit/index.json"), "utf8")));
}
const PACK = { mdi: "Material", tabler: "Tabler", emoji: "Emoji" };
const svgCache = new Map();
function kitSvg(file, n) {
  if (!svgCache.has(file)) svgCache.set(file, JSON.parse(fs.readFileSync(path.join(ROOT, "public/slide-kit", file + ".json"), "utf8")));
  return svgCache.get(file)[n];
}
function partPreview(sku) {
  const row = kit().find((r) => (r[0] === "VEX IQ" || r[0] === "VEX GO") && r[1].endsWith("· " + sku));
  return row && path.join(ROOT, "public", row[2]);
}

/** Ref resolver handed to compose(). */
function resolver(dir) {
  const assets = path.join(dir, "assets");
  return (ref, color) => {
    const [kind, ...rest] = ref.split(":"), val = rest.join(":");
    if (kind === "file") { const f = path.join(assets, val); return fs.existsSync(f) ? fileAsset(f) : undefined; }
    if (kind === "cad" || kind === "part") {
      const local = ["png", "jpg", "webp"].map((e) => path.join(assets, "cad-" + val + "." + e)).find((f) => fs.existsSync(f));
      const f = local || partPreview(val);
      return f && fs.existsSync(f) ? fileAsset(f, kind === "cad" ? { cad: val } : {}) : undefined;
    }
    if (kind === "vector") {
      if (!vectors.some((v) => v.name === val)) return undefined;
      return { image: vectorImage(val, color), ratio: 2, vector: val, name: val };
    }
    if (kind === "icon") {
      const [pack, name] = val.split("/");
      const row = kit().find((r) => r[0] === PACK[pack] && r[1] === name && r[3] !== undefined);
      if (!row) return undefined;
      const svg = kitSvg(row[2], row[3]).replace("<svg ", '<svg width="768" height="768" ').replaceAll("currentColor", color);
      return { image: "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64"), ratio: 1, name };
    }
    return undefined;
  };
}

// ---------- commands ----------
async function extract(src, dir) {
  const deck = src.endsWith(".json") ? JSON.parse(fs.readFileSync(src, "utf8")) : await loadPackage(src);
  const assets = path.join(dir, "assets");
  fs.mkdirSync(assets, { recursive: true });
  const seen = new Map(), outline = [];
  deck.pages.forEach((p, pi) => {
    const page = { n: pi + 1, bg: p.bg, timer: p.timer, lab: p.lab, notes: p.notes, items: [] };
    p.items.forEach((it, ii) => {
      if (!it.image?.startsWith("data:")) { if (it.text) page.items.push(it.text); return; }
      const m = /^data:image\/([a-z+]+);base64,/.exec(it.image);
      if (!m) return;
      const hash = crypto.createHash("sha1").update(it.image).digest("hex").slice(0, 8);
      if (!seen.has(hash)) {
        const ext = { "svg+xml": "svg", jpeg: "jpg" }[m[1]] || m[1];
        const base = it.x > 1050 && it.y < 60 ? "logo" : it.cad ? "cad-" + it.cad : it.video ? "poster-" + path.basename(it.video, path.extname(it.video)) : it.vector ? "vector-" + hash : `p${String(pi + 1).padStart(2, "0")}-${ii}`;
        let name = base + "." + ext;
        for (let k = 2; [...seen.values()].includes(name); k++) name = base + "-" + k + "." + ext;
        fs.writeFileSync(path.join(assets, name), Buffer.from(it.image.slice(m[0].length), "base64"));
        seen.set(hash, name);
      }
      page.items.push({ asset: seen.get(hash), ...(it.cad && { cad: it.cad }), ...(it.video && { video: it.video }), ...(it.name && { name: it.name }), box: [it.x, it.y, it.w, it.h].map(Math.round) });
    });
    outline.push(page);
  });
  fs.writeFileSync(path.join(dir, "source-outline.json"), JSON.stringify({ title: deck.title, pages: outline }, null, 1));
  console.log(`✓ ${seen.size} ảnh → ${assets}\n✓ dàn ý gốc (không ảnh) → ${path.join(dir, "source-outline.json")}`);
}

function build(dir) {
  const specFile = path.join(dir, "spec.json");
  if (!fs.existsSync(specFile)) die("thiếu " + specFile);
  const spec = JSON.parse(fs.readFileSync(specFile, "utf8"));
  const { deck, issues } = compose(spec, resolver(dir));
  const out = path.join(dir, "out");
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "deck.json"), JSON.stringify(deck));
  const cads = new Set(deck.pages.flatMap((p) => p.items.map((i) => i.cad).filter(Boolean)));
  for (const k of cads) if (!fs.existsSync(path.join(ROOT, "public/slides/cad", k + ".cadp"))) issues.push({ slide: 0, level: "warn", msg: `3D "${k}" chưa có gói nhanh — chạy: npm run -s slides -- bake ${k}` });
  for (const i of issues) console.log(`${i.level === "error" ? "✗" : "!"} slide ${i.slide}: ${i.msg}`);
  const errors = issues.filter((i) => i.level === "error").length;
  const size = fs.statSync(path.join(out, "deck.json")).size;
  console.log(`${errors ? "✗" : "✓"} ${deck.pages.length} slide · ${(size / 1e6).toFixed(2)} MB · ${errors} lỗi · ${issues.length - errors} cảnh báo`);
  return { deck, errors };
}

function html(deck, only) {
  const font = (p) => pathToFileURL(path.join(ROOT, "node_modules/@fontsource", p)).href;
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const pages = deck.pages.map((p, n) => only && !only.includes(n + 1) ? "" : `<section class="paper" data-n="${n + 1}" style="background:${p.bg}">` +
    p.items.filter((i) => !i.hidden).map((i, k) => `<div data-k="${k}" class="${i.text ? "t" : ""}" style="left:${i.x / 12.8}%;top:${i.y / 7.2}%;width:${i.w / 12.8}%;height:${i.h / 7.2}%;${i.fill ? "background:" + i.fill + ";" : ""}border-radius:${i.circle ? "50%" : i.round ? "1.4cqw" : 0};color:${i.color || "#222"};font-family:'${i.bold && (i.size || 0) > 34 ? "Phudu" : "Be Vietnam Pro"}';font-weight:${i.bold ? 700 : 400};font-size:${(i.size || 24) / 12.8}cqw;text-align:${i.align || "left"};justify-content:${i.middle ? "center" : "start"}">${i.countdown ? `<div class="cd"><i>${esc(i.countdown.name)}</i><b>${String(Math.floor(i.countdown.seconds / 60)).padStart(2, "0")}:${String(i.countdown.seconds % 60).padStart(2, "0")}</b></div>` : i.image ? `<img src="${i.image}">${i.video ? '<b class="play">▶</b>' : ""}${i.cad ? '<b class="cad">3D</b>' : ""}` : esc(i.text || "")}</div>`).join("") +
    (p.lab&&!p.items.some(i=>i.labLaunch) ? `<b class="lab">${p.lab.solution ? "Chạy đáp án 3D" : p.lab.challenge ? "Mở sân RoboCode 3D" : "Lập trình và chạy 3D"}</b>` : "") + (p.timer ? `<b class="timer">⏱ ${esc(p.timer.name)} ${p.timer.minutes}′</b>` : "") + "</section>").join("");
  return `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="${font("be-vietnam-pro/400.css")}"><link rel="stylesheet" href="${font("be-vietnam-pro/700.css")}"><link rel="stylesheet" href="${font("phudu/700.css")}"><style>
body{margin:0;background:#cfd6e4}.paper{width:1280px;aspect-ratio:16/9;container-type:inline-size;position:relative;overflow:hidden;margin:0 0 8px}
.paper>div{position:absolute;display:flex;flex-direction:column;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.12;box-sizing:border-box}
.paper img{display:block;width:100%;height:100%}.play,.cad,.lab,.timer{position:absolute;font:700 14px 'Be Vietnam Pro';color:#fff;background:#0009;border-radius:8px;padding:2px 8px}
.play{left:50%;top:50%;transform:translate(-50%,-50%);font-size:40px;border-radius:50%;padding:6px 18px}.cad{right:6px;top:6px}.lab{left:50%;bottom:8px;transform:translateX(-50%);background:#500CBC}.timer{right:17%;top:2px;background:#201749}
.over{outline:3px dashed #f0f}.cd{width:100%;height:100%;container-type:size;background:#151515;border-radius:inherit;color:#fff;display:grid;place-items:center;position:relative;font-family:Phudu}.cd b{font-size:min(66cqh,31cqw);font-weight:800;line-height:1}.cd i{position:absolute;left:5cqw;top:4cqh;font:600 min(13cqh,7cqw) 'Be Vietnam Pro';font-style:normal;color:#ffffffb0}</style>${pages}`;
}

async function render(dir) {
  const deck = JSON.parse(fs.readFileSync(path.join(dir, "out/deck.json"), "utf8"));
  const only = opt("pages")?.split(",").map(Number);
  const out = path.join(dir, "out");
  for (const f of fs.readdirSync(out)) if (/^slide-\d+\.png$/.test(f) && !only) fs.rmSync(path.join(out, f));
  const page = path.join(out, "render.html");
  fs.writeFileSync(page, html(deck, only));
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_EXECUTABLE || undefined });
  const tab = await browser.newPage({ javaScriptEnabled:false, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await tab.route(/^https?:/, route=>route.abort());
  await tab.goto(pathToFileURL(page).href);
  await tab.evaluate(() => document.fonts.ready);
  await tab.waitForTimeout(300);
  const over = await tab.$$eval(".paper", (ps) => ps.flatMap((p) => [...p.querySelectorAll("div.t")].filter((d) => d.scrollHeight > d.clientHeight + 2 || d.scrollWidth > d.clientWidth + 2).map((d) => (d.classList.add("over"), { n: +p.dataset.n, text: d.textContent.slice(0, 50) }))));
  for (const el of await tab.$$(".paper")) {
    const n = await el.getAttribute("data-n");
    await el.screenshot({ path: path.join(out, `slide-${n.padStart(2, "0")}.png`) });
  }
  // contact sheet: 4 columns at 1/4 scale
  const shots = fs.readdirSync(out).filter((f) => /^slide-\d+\.png$/.test(f)).sort();
  await tab.setContent(`<body style="margin:0;background:#1c2233;display:grid;grid-template-columns:repeat(4,320px);gap:6px;padding:6px;width:max-content">${shots.map((f) => `<figure style="margin:0;position:relative"><img style="width:320px;display:block" src="data:image/png;base64,${fs.readFileSync(path.join(out, f)).toString("base64")}"><figcaption style="position:absolute;left:4px;top:2px;color:#fff;background:#000a;font:12px sans-serif;padding:0 4px">${f.slice(6, 8)}</figcaption></figure>`).join("")}</body>`);
  await (await tab.$("body")).screenshot({ path: path.join(out, "sheet.png") });
  await browser.close();
  fs.writeFileSync(path.join(out,"overflow.json"), JSON.stringify(over));
  for (const o of over) console.log(`! slide ${o.n}: chữ tràn khung "${o.text}…"`);
  console.log(`✓ ${shots.length} ảnh → ${out}  ·  tổng quan: ${path.join(out, "sheet.png")}  ·  ${over.length} chỗ tràn chữ`);
}

async function push(dir) {
  const slug = opt("slug") || die("cần --slug");
  const { deck, errors } = build(dir);
  if (errors && !args.includes("--force")) die("còn lỗi, sửa spec trước (hoặc --force)");
  const { row, base } = await shared(slug);
  const images = base.pages.flatMap((p) => p.items.map((i) => i.image || "").filter(Boolean));
  const draft = { ...deck, pages: deck.pages.map((p) => ({ ...p, items: p.items.map((i) => { const k = i.image ? images.indexOf(i.image) : -1; return k < 0 ? i : { ...i, image: "@" + k }; }) })) };
  const size = Buffer.byteLength(JSON.stringify(draft));
  if (size > 4_000_000) die(`bản đăng ${(size / 1e6).toFixed(2)} MB > 4 MB: dùng lại ảnh của gói gốc hoặc nén ảnh mới`);
  if (args.includes("--dry")) return console.log(`✓ thử: ${(size / 1e6).toFixed(2)} MB, ${images.length} ảnh dùng lại từ gói gốc (chưa đăng)`);
  const now = await api("rpc/robotics_slide_current", { target: slug });
  console.log(`… ${slug}: revision ${now.revision}, ${(size / 1e6).toFixed(2)} MB, ${images.length} ảnh dùng lại từ gói gốc`);
  if(String(now.revision)!==opt("expected"))die("Provide --expected <reviewed revision>. Current: "+now.revision)
  const ok = await api("rpc/robotics_slide_commit", { target: slug, expected: now.revision, draft });
  if (!ok) die("bài vừa được người khác sửa (revision đổi). Mở lại, gộp thay đổi rồi đăng lại.");
  console.log(`✓ đã đăng ${slug} → revision ${now.revision + 1}. Mở: http://localhost:3100/challenges/slides#shared=${slug}`);
}

function icons(q) {
  const s = q.toLowerCase();
  const tag = { Material: "icon:mdi/", Tabler: "icon:tabler/", Emoji: "icon:emoji/" };
  const hits = [
    ...vectors.filter((v) => v.name.toLowerCase().includes(s)).map((v) => "vector:" + v.name + "   (" + v.category + ")"),
    ...kit().filter((r) => r[1].toLowerCase().includes(s)).sort((x, y) => (x[1].toLowerCase() !== s) - (y[1].toLowerCase() !== s) || x[1].length - y[1].length).slice(0, 40).map((r) => (tag[r[0]] ? tag[r[0]] + r[1] : (r[0] === "VEX IQ" || r[0] === "VEX GO" ? "part:" + r[1].split("· ").pop() + "   (" + r[0] + " " + r[1] + ")" : r[1]))),
  ];
  console.log(hits.join("\n") || "không thấy — tạo vector mới trong app/challenges/slides/vectors.ts");
}


/** One program line → Blockly XML for a VEXcode IQ block. Lines (case-insensitive):
 *  when started · set drive velocity 50 · set turn velocity 30 · drive forward|reverse 600 mm|inches
 *  drive forward (forever) · turn right|left 90 · turn right (forever) · stop driving · wait 2
 *  wait until touchled|bumper · spin motor forward · stop motor · print TEXT · clear screen */
function iqBlock(line) {
  const n = (name, v) => `<value name="${name}"><shadow type="math_number"><field name="NUM">${v}</field></shadow></value>`;
  const l = line.trim().toLowerCase(), num = (l.match(/-?\d+(\.\d+)?/) || [])[0];
  let m;
  if (l === "when started") return ["iq_events_when_started", ""];
  if ((m = /^set drive velocity/.exec(l))) return ["iq_drivetrain_set_drive_velocity", '<field name="UNITS">pct</field>' + n("VELOCITY", num)];
  if ((m = /^set turn velocity/.exec(l))) return ["iq_drivetrain_set_turn_velocity", '<field name="UNITS">pct</field>' + n("VELOCITY", num)];
  if ((m = /^drive (forward|reverse)(?: (\d+(?:\.\d+)?) ?(mm|inches))?/.exec(l)))
    return m[2] ? ["iq_drivetrain_drive_for", `<field name="DIRECTION">${m[1] === "forward" ? "fwd" : "rev"}</field><field name="UNITS">${m[3] === "inches" ? "inches" : "mm"}</field>` + n("AMOUNT", m[2])] : ["iq_drivetrain_drive", `<field name="DIRECTION">${m[1] === "forward" ? "fwd" : "rev"}</field>`];
  if ((m = /^turn (right|left)(?: (\d+(?:\.\d+)?))?/.exec(l)))
    return m[2] ? ["iq_drivetrain_turn_for", `<field name="TURNDIRECTION">${m[1]}</field>` + n("AMOUNT", m[2])] : ["iq_drivetrain_turn", `<field name="TURNDIRECTION">${m[1]}</field>`];
  if (l === "stop driving" || l === "stop") return ["iq_motion_stop_driving", ""];
  if ((m = /^wait until (touchled|bumper)/.exec(l))) return ["iq_control_wait_until", `<value name="CONDITION"><block type="iq_sensing_pressing_${m[1]}"/></value>`];
  if (/^wait/.test(l)) return ["iq_control_wait", n("DURATION", num)];
  if (/^spin motor/.test(l)) return ["iq_motion_spin", ""];
  if (/^stop motor/.test(l)) return ["iq_motion_stop_motor", ""];
  if (/^clear/.test(l)) return ["iq_looks_clear_all_rows_new", ""];
  if ((m = /^print (.+)/i.exec(line.trim()))) return ["iq_looks_print_new", `<value name="DATA"><shadow type="text"><field name="TEXT">${m[1].replace(/[<&]/g, "")}</field></shadow></value>`];
  throw Error("chưa hiểu dòng lệnh: " + line);
}
async function blocks(dir) {
  const file = path.join(dir, "programs.json");
  if (!fs.existsSync(file)) die("thiếu " + file + ' — dạng {"nv1-dapan": ["when started", "drive forward 600 mm", "stop driving"]}');
  const programs = JSON.parse(fs.readFileSync(file, "utf8"));
  const base = opt("url") || "http://localhost:3100";
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch();
  const tab = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2 });
  await tab.goto(base + "/slides/iq-editor.html?render=1");
  await tab.waitForFunction(() => window.renderReady, null, { timeout: 90000 });
  fs.mkdirSync(path.join(dir, "assets"), { recursive: true });
  for (const [name, lines] of Object.entries(programs)) {
    const xml = "<xml>" + lines.map(iqBlock).reduceRight((next, [type, inner]) => `<block type="${type}">${inner}${next ? "<next>" + next + "</next>" : ""}</block>`, "") + "</xml>";
    const r = await tab.evaluate((x) => window.renderBlocks(x), xml);
    await tab.waitForTimeout(150);
    const out = path.join(dir, "assets", "blocks-" + name + ".png");
    await tab.screenshot({ path: out, clip: { x: Math.max(0, r.x - 6), y: Math.max(0, r.y - 6), width: r.w + 12, height: r.h + 12 }, omitBackground: true });
    console.log(`✓ blocks-${name}.png  (${lines.length} khối)`);
  }
  await browser.close();
}

async function shots(dir, key) {
  const views = (opt("views") || "iso,front,side,top").split(",");
  const dirs = { iso: [-1, 0.42, 0.8], front: [0, 0.25, 1], back: [0, 0.25, -1], side: [-1, 0.2, 0], top: [0.001, 1, 0.001], three: [1, 0.5, 0.9] };
  const base = opt("url") || "http://localhost:3100";
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch();
  const tab = await browser.newPage({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 1 });
  await tab.goto(base + "/slides/cad.html#" + encodeURIComponent(key));
  await tab.waitForFunction(() => window.cadReady, null, { timeout: 60000 });
  await tab.addStyleTag({ content: "button{display:none}body{background:transparent}" });
  fs.mkdirSync(path.join(dir, "assets"), { recursive: true });
  for (const v of views) {
    if (!dirs[v]) die("góc không hợp lệ: " + v);
    await tab.evaluate(([d]) => window.view(...d, 0.92), [dirs[v]]);
    await tab.waitForTimeout(150);
    const name = v === "iso" ? "cad-" + key + ".png" : key + "-" + v + ".png";
    const b = await tab.evaluate(() => window.bounds());
    const pad = 12, clip = b && { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad), width: b.w + pad * 2, height: b.h + pad * 2 };
    await tab.screenshot({ path: path.join(dir, "assets", name), omitBackground: true, ...(clip ? { clip } : {}) });
    console.log("✓ " + name);
  }
  await browser.close();
}

async function pack(dir) {
  const slug = opt("slug") || die("cần --slug");
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) die("slug chỉ gồm a-z, 0-9, -");
  const { deck, errors } = build(dir);
  if (errors && !args.includes("--force")) die("còn lỗi, sửa spec trước");
  const { default: JSZip } = await import("jszip");
  const { createHash, randomBytes } = await import("node:crypto");
  const zip = new JSZip();
  zip.file("lesson.json", JSON.stringify({ folder: opt("folder") || "semiB", deck }));
  const bytes = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 9 } });
  const b64 = bytes.toString("base64");
  if (b64.length > 8_000_000) die(`gói ${(b64.length / 1e6).toFixed(2)} MB > 8 MB: nén ảnh trong assets/`);
  const out = path.join(dir, "out");
  const ticketFile = path.join(out, "ticket.json");
  const old = fs.existsSync(ticketFile) && JSON.parse(fs.readFileSync(ticketFile, "utf8"));
  const ticket = old && old.slug === slug ? old.ticket : randomBytes(32).toString("hex");
  const hash = createHash("sha256").update(ticket, "utf8").digest("hex");
  const q = (v) => "'" + String(v).replace(/'/g, "''") + "'";
  fs.writeFileSync(path.join(out, "lesson.mindx"), bytes);
  fs.writeFileSync(ticketFile, JSON.stringify({ slug, ticket }));
  fs.writeFileSync(path.join(out, "register.sql"),
    `-- Tạo bài dùng chung ${slug}: chạy một lần trong Supabase SQL Editor (quyền quản trị), rồi chạy: npm run -s slides -- fill ${path.relative(ROOT, dir).replace(/\\/g, "/")}\n` +
    `insert into public.robotics_slide_packages(token_hash) values (${q(hash)});\n` +
    `insert into public.robotics_slide_catalog(slug, folder, title, pages, ticket) values (${q(slug)}, ${q(opt("folder") || "semiB")}, ${q(deck.title)}, ${deck.pages.length}, ${q(ticket)});\n`);
  console.log(`✓ gói ${(b64.length / 1e6).toFixed(2)} MB (base64) → ${path.join(out, "lesson.mindx")}\n✓ SQL đăng ký → ${path.join(out, "register.sql")}`);
}
async function fill(dir) {
  const { slug, ticket } = JSON.parse(fs.readFileSync(path.join(dir, "out", "ticket.json"), "utf8"));
  const b64 = fs.readFileSync(path.join(dir, "out", "lesson.mindx")).toString("base64");
  const [row] = await api("robotics_slide_catalog?select=slug,ticket&slug=eq." + encodeURIComponent(slug));
  if (!row) die(`chưa có ${slug} trong robotics_slide_catalog: chạy out/register.sql trước`);
  if (row.ticket !== ticket) die("ticket trong catalog khác out/ticket.json");
  const ok = await api("rpc/robotics_slide_fill", { ticket, body: b64 });
  if (!ok) die("gói đã được nạp trước đó (hoặc chưa có chỗ trống). Sửa tiếp bằng lệnh push.");
  const back = await api("rpc/robotics_slide_read", { ticket });
  if (back !== b64) die("đọc lại không khớp");
  console.log(`✓ đã nạp ${slug}. Mở: http://localhost:3100/challenges/slides#shared=${slug}`);
}

async function bake(keys) {
  if (!keys.length) {
    const found = new Set(["wind"]);
    for (const d of fs.readdirSync(path.join(ROOT, "content/slides"))) {
      const f = path.join(ROOT, "content/slides", d, "spec.json");
      if (fs.existsSync(f)) for (const m of fs.readFileSync(f, "utf8").matchAll(/"cad:([-a-z0-9]+)"|"cad":\s*"([-a-z0-9]+)"/gi)) found.add(m[1] || m[2]);
    }
    keys = [...found];
  }
  const base = opt("url") || "http://localhost:3100";
  const out = path.join(ROOT, "public/slides/cad");
  fs.mkdirSync(out, { recursive: true });
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch();
  const tab = await browser.newPage();
  await tab.goto(base + "/slides/cad-bake.html");
  await tab.waitForFunction(() => window.ready);
  for (const key of keys.filter((k) => !k.startsWith("--") && k !== base)) {
    const t = Date.now();
    const data = Buffer.from(await tab.evaluate((k) => window.bake(k), key), "base64");
    fs.writeFileSync(path.join(out, key + ".cadp"), data);
    console.log(`✓ ${key}.cadp  ${(data.length / 1e6).toFixed(2)} MB  (${Date.now() - t} ms)`);
  }
  await browser.close();
}

const dirArg = (i) => path.resolve(args[i] || die("thiếu thư mục bài"));
if(cmd==="snapshot"){
 const slug=args[0], out=path.join(dirArg(1),"out")
 const {base,row}=await shared(slug)
 const v=await api("rpc/robotics_slide_current",{target:slug})
 if(v.revision!==row.revision)die("Revision changed")
 const images=base.pages.flatMap(p=>p.items.map(i=>i.image).filter(Boolean))
 const deck=v.content||base
 for(const page of deck.pages)for(const item of page.items){
   if(item.image?.startsWith("@")){
     item.image=images[Number(item.image.slice(1))]
     if(!item.image)die("Missing image")
   }
 }
 fs.mkdirSync(out,{recursive:true})
 fs.writeFileSync(path.join(out,"deck.json"),JSON.stringify(deck))
 fs.writeFileSync(path.join(out,"source.json"),JSON.stringify({slug,revision:v.revision}))
 console.log(slug,v.revision,deck.pages.length)
}else if (cmd === "extract") await extract(path.resolve(args[0]), dirArg(1));
else if(cmd==="course"){
 const root=dirArg(0)
 const folders=fs.readdirSync(root,{withFileTypes:true}).filter(f=>f.isDirectory()&&fs.existsSync(path.join(root,f.name,"spec.json")))
 if(!folders.length)die("No lesson specs")
 for(const folder of folders){
  const dir=path.join(root,folder.name)
  const {errors}=build(dir)
  if(errors){process.exitCode=1;continue}
  await render(dir)
  if(JSON.parse(fs.readFileSync(path.join(dir,"out/overflow.json"))).length)process.exitCode=1
 }
}
else if (cmd === "build") { if (build(dirArg(0)).errors) process.exit(1); }
else if (cmd === "render") await render(dirArg(0));
else if (cmd === "push") await push(dirArg(0));
else if (cmd === "icons") icons(args.join(" "));
else if (cmd === "blocks") await blocks(dirArg(0));
else if (cmd === "shots") await shots(dirArg(0), args[1] || die("thiếu key 3D"));
else if (cmd === "pack") await pack(dirArg(0));
else if (cmd === "fill") await fill(dirArg(0));
else if (cmd === "bake") await bake(args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--url"));
else console.log(fs.readFileSync(new URL(import.meta.url), "utf8").split("\n").slice(1, 10).join("\n"));
