import SvgCode from "./svg-code";
import { vectors, vectorImage } from "./vectors";
import { blocks, categories } from "./blocks";
import { SOUNDS, AMBIENTS, ring, pulse, format, type Sound, type Ambient } from "./countdown";
import "./elements.css";
import { useEffect, useState, useMemo } from "react";
import { get, set } from "idb-keyval";
import { catalog } from "./storage";
import type { Item } from "./deck";
type Asset = [string, string, string, number?];
const cache = new Map<string, Promise<string[]>>();
async function url([, , file, n]: Asset, color: string) {
  if (n === undefined) return file;
  if (!cache.has(file))
    cache.set(
      file,
      fetch("/slide-kit/" + file + ".json")
        .then((r) => {
          if (!r.ok) throw Error();
          return r.json();
        })
        .catch((e) => {
          cache.delete(file);
          throw e;
        }),
    );
  const svg = (await cache.get(file)!)[n]
    .replace("<svg ", '<svg width="768" height="768" ')
    .replaceAll("currentColor", color);
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
function clean(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d")
    .replaceAll("-", " ");
}
const vi: Record<string, string> = {
  "banh xe": "wheel",
  "banh rang": "gear",
  "cam bien": "sensor",
  "dong co": "motor",
  "mui ten": "arrow",
  den: "light",
  "may tinh": "computer",
  "trai tim": "heart",
  "khoa hoc": "science",
  "ten lua": "rocket",
  "ngoi sao": "star",
  truc: "shaft",
  chot: "pin",
  thanh: "beam",
  tam: "plate",
  mat: "eye",
  "nam cham": "magnet",
  "lap trinh": "code",
  nao: "brain",
  "pin sac": "battery",
  xe: "car",
  "hinh tron": "circle",
  dung: "check",
  sai: "close",
  "dong ho": "clock",
  "dem nguoc": "timer",
  "hen gio": "timer",
  sach: "book",
  "hoc sinh": "student",
  hoa: "flower",
  "dau hoi": "question",
  "y tuong": "bulb",
  cup: "trophy",
};
const tags = [
  "Slide",
  "Đồng hồ",
  "SVG",
  "Mã SVG",
  "Tabler",
  "Material",
  "Emoji",
  "VEX GO",
  "VEX IQ",
  "Đã lưu",
];
export default function Elements({
  insert,
  Surface,
  selected,
  replace,
}: {
  insert: (items: Item[]) => void;
  Surface: React.ComponentType<{ page: import("./deck").Page }>;
  selected?: Item;
  replace: (i: Item) => void;
}) {
  const [category, K] = useState("");
  const [index, I] = useState<Asset[]>([]),
    [query, Q] = useState(""),
    [group, G] = useState(tags[0]),
    [color, C] = useState("#500cbc"),
    [limit, N] = useState(48),
    [images, U] = useState<Record<string, string>>({}),
    [error, X] = useState(""),
    [saved, S] = useState<Item[]>([]);
  useEffect(() => {
    get<Item[]>("favorites", catalog())
      .then((v) => S(v || []))
      .catch(() => X("Chưa đọc được mục đã lưu"));
  }, []);
  const needsIndex =
    group !== "Mã SVG" &&
    group !== "SVG" &&
    group !== "Đã lưu" &&
    group !== "Đồng hồ" &&
    (group !== "Slide" || !!query.trim());
  useEffect(() => {
    if (!needsIndex || index.length) return;
    fetch("/slide-kit/index.json")
      .then((r) => r.json())
      .then(I)
      .catch(() => X("Chưa tải được thư viện"));
  }, [needsIndex, index.length]);
  async function store(v: Item[]) {
    try {
      await set("favorites", v, catalog());
      S(v);
      G("Đã lưu");
    } catch {
      X("Không lưu được thành phần");
    }
  }
  const term = clean(query.trim());
  const word = vi[term] || term;
  const results = useMemo(
    () =>
      index.filter(
        (a) =>
          ((group === tags[0] && !!term) || a[0] === group) &&
          (!term || clean(a[1]).includes(word) || clean(a[1]).includes(term)),
      ),
    [index, group, term, word, query],
  );
  useEffect(() => {
    let live = true;
    const visible = results.slice(0, limit);
    U({});
    Promise.all(visible.map(async (a) => [a.join("|"), await url(a, color)]))
      .then((v) => {
        if (live) U(Object.fromEntries(v));
      })
      .catch(() => {
        if (live) X("Không tải được ảnh. Hãy mở lại kho thành phần.");
      });
    return () => {
      live = false;
    };
  }, [index, query, group, color, limit]);
  async function place(src: string, asset:Asset) {
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      const scale = 768 / Math.max(img.width, img.height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas
        .getContext("2d")!
        .drawImage(img, 0, 0, canvas.width, canvas.height);
      const w = canvas.width / 3,
        h = canvas.height / 3;
      insert([
        {
          x: (1280 - w) / 2,
          y: (720 - h) / 2,
          w,
          h,
          image: canvas.toDataURL(),
          name:asset[1],
          cad:asset[0].startsWith("VEX ")?(asset[0]==="VEX GO"?"go-":"")+asset[2].split("/").at(-2):undefined,
        },
      ]);
    } catch {
      X("Không thể thêm ảnh này");
    }
  }
  return (
    <div className="el-box">
      <div
        className="el-search"
        style={group === "Mã SVG" ? { display: "none" } : undefined}
      >
        <input
          placeholder="Tìm sơ đồ, mục tiêu, robot…"
          value={query}
          onChange={(e) => {
            Q(e.target.value);
            K("");
            N(48);
            if (group === "Đã lưu") G(tags[0]);
          }}
        />
        {["Material", "Tabler", "SVG"].includes(group) && (
          <label>
            Màu chính{" "}
            <input
              type="color"
              value={color}
              onChange={(e) => C(e.target.value)}
            />
          </label>
        )}
      </div>
      <div className="el-tabs">
        {tags.map((g) => (
          <button
            key={g}
            aria-pressed={g === group}
            onClick={() => {
              G(g);
              K("");
              Q("");
              N(48);
            }}
          >
            {g}
          </button>
        ))}
      </div>
      {error && <p>{error}</p>}
      <div className="el-scroll" key={group + query}>
        {group !== "Slide" && group !== "Đồng hồ" && /dong ho|dem nguoc|hen gio|bam gio|timer|countdown|clock|stopwatch/.test(term) && (
          <div className="block-pack">
            <h3>Đồng hồ đếm ngược</h3>
            <div>
              {blocks.filter((b) => b.items.some((i) => i.countdown)).map((b) => (
                <button key={b.name} title={b.name} onClick={() => insert(b.items)}>
                  <div><Surface page={{ bg: "#f6f7fb", items: b.items }} /></div>
                  <span>{b.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {group === "Đồng hồ" ? (
          <ClockMaker insert={insert} Surface={Surface} />
        ) : group === "Mã SVG" ? (
          <SvgCode insert={insert} selected={selected} replace={replace} />
        ) : group === "Đã lưu" ? (
          <>
            {!saved.length && (
              <p>
                Chọn đối tượng trên trang, mở Thành phần rồi nhấn Lưu đối tượng
                đang chọn.
              </p>
            )}
            <div className="el-grid">
              {saved.map((v, j) => (
                <div key={j}>
                  <button onClick={() => insert([v])}>
                    {v.image ? (
                      <img alt="" src={v.image} />
                    ) : (
                      <span style={{ background: v.fill }}>
                        {v.text || "Hình"}
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => store(saved.filter((_, n) => n !== j))}
                  >
                    Gỡ
                  </button>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            {(group === "SVG" || (group === "Slide" && term)) && (
              <>
                <div className="block-head">
                  <strong>SVG · MindX</strong>
                  <select
                    aria-label="Nhóm SVG"
                    value={group === "SVG" ? category : ""}
                    onChange={(e) => {
                      G("SVG");
                      K(e.target.value);
                    }}
                  >
                    <option value="">Tất cả ({vectors.length})</option>
                    {Array.from(new Set(vectors.map((v) => v.category))).map(
                      (g) => (
                        <option key={g}>{g}</option>
                      ),
                    )}
                  </select>
                </div>
                {Array.from(new Set(vectors.map((v) => v.category)))
                  .filter((g) => !category || g === category)
                  .map((g) => {
                    const rows = vectors.filter(
                      (v) =>
                        v.category === g &&
                        clean(g + " " + v.name).includes(term),
                    );
                    if (!rows.length) return null;
                    return (
                      <div className="block-pack" key={g}>
                        <h3>{g}</h3>
                        <div>
                          {rows.map(({ name }) => {
                            const image = vectorImage(name, color);
                            return (
                              <button
                                key={name}
                                title={name}
                                onClick={() =>
                                  insert([
                                    {
                                      name,
                                      vector: name,
                                      color,
                                      image,
                                      x: 440,
                                      y: 260,
                                      w: 400,
                                      h: 200,
                                    },
                                  ])
                                }
                              >
                                <img
                                  alt=""
                                  src={image}
                                  style={{
                                    width: "100%",
                                    padding: 6,
                                    background: "#f6f7fc",
                                  }}
                                />
                                <span>{name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                {group === "SVG" &&
                  !vectors.some(
                    (v) =>
                      clean(v.category + " " + v.name).includes(term) &&
                      (!category || v.category === category),
                  ) && <p>Không tìm thấy SVG phù hợp.</p>}
              </>
            )}
            {group === "Slide" && (
              <>
                <div className="block-head">
                  <strong>MindX Robotics</strong>
                  <select
                    aria-label="Loại thành phần"
                    value={category}
                    onChange={(e) => K(e.target.value)}
                  >
                    <option value="">Tất cả ({blocks.length})</option>
                    {categories.filter((c) => c !== "Đồng hồ đếm ngược").map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
                {categories
                  .filter((c) => c !== "Đồng hồ đếm ngược" && (!category || c === category))
                  .map((c) => {
                    const rows = blocks.filter(
                      (b) =>
                        b.category === c &&
                        clean(b.category + " " + b.name).includes(term),
                    );
                    if (!rows.length) return null;
                    return (
                      <div className="block-pack" key={c}>
                        <h3>{c}</h3>
                        <div>
                          {rows.map((b) => (
                            <button
                              key={b.name}
                              title={b.name}
                              onClick={() => insert(b.items)}
                            >
                              <div>
                                <Surface
                                  page={{ bg: "#f6f7fb", items: b.items }}
                                />
                              </div>
                              <span>{b.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
              </>
            )}
            {group !== "SVG" && (group !== "Slide" || term) && (
              <>
                <h3>
                  {index.length
                    ? results.length.toLocaleString("vi-VN") + " thành phần"
                    : "Đang tải…"}
                </h3>
                <div className="el-grid">
                  {results.slice(0, limit).map((a) => {
                    const id = a.join("|"),
                      src = images[id];
                    return (
                      <button
                        title={a[1]}
                        key={id}
                        disabled={!src}
                        onClick={() => place(src,a)}
                      >
                        {src && <img src={src} alt="" />}
                        <span>{a[0].startsWith("VEX ")?"↻ 3D · ":""}{a[1]}</span>
                      </button>
                    );
                  })}
                </div>
                {results.length > limit && (
                  <button onClick={() => N(limit + 48)}>Xem thêm</button>
                )}
              </>
            )}
          </>
        )}
      </div>
      {selected && (
        <button onClick={() => store([selected, ...saved])}>
          ＋ Lưu đối tượng đang chọn
        </button>
      )}
      <small>
        Nguồn ·{" "}
        <a href="/slide-kit/tabler.txt" target="_blank">
          Tabler
        </a>{" "}
        ·{" "}
        <a href="/slide-kit/Templarian.txt" target="_blank">
          Pictogrammers
        </a>{" "}
        ·{" "}
        <a href="/slide-kit/microsoft.txt" target="_blank">
          Microsoft Fluent
        </a>
      </small>
    </div>
  );
}

/** "Đồng hồ" tab: build a countdown with any length, label, sound and size, or pick a preset. */
function ClockMaker({ insert, Surface }: { insert: (items: Item[]) => void; Surface: React.ComponentType<{ page: import("./deck").Page }> }) {
  const [name, setName] = useState("Lập trình"),
    [h, H] = useState(0), [m, M] = useState(25), [sec, Sx] = useState(0),
    [sound, So] = useState<Sound>("bell"),
    [size, Sz] = useState<"small" | "medium" | "large" | "full">("medium"),
    [label, L] = useState(true),
    [running, R] = useState<Ambient>("last10"),
    [volume, V] = useState(0.7);
  const seconds = Math.max(1, Math.min(36000, h * 3600 + m * 60 + sec));
  const boxes = { small: { x: 1004, y: 16, w: 218, h: 104 }, medium: { x: 390, y: 230, w: 500, h: 250 }, large: { x: 240, y: 160, w: 800, h: 400 }, full: { x: 0, y: 0, w: 1280, h: 720 } };
  const item = (s = seconds, n = name): Item => ({ ...boxes[size], round: size !== "full", countdown: { name: n.trim() || "Hoạt động", seconds: s, sound, running, volume, ...(label ? {} : { label: false }) } });
  const num = (v: string, max: number) => Math.max(0, Math.min(max, Math.floor(+v || 0)));
  return (
    <div className="clock-maker">
      <div className="clock-preview"><Surface page={{ bg: "#f6f7fb", items: [{ x: 240, y: 160, w: 800, h: 400, round: true, countdown: item().countdown }] }} /></div>
      <label>Tên hoạt động<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Lắp ráp, Lập trình…" /></label>
      <div className="cd-time">
        <label>Giờ<input type="number" min="0" max="9" value={h} onChange={(e) => H(num(e.target.value, 9))} /></label>
        <label>Phút<input type="number" min="0" max="59" value={m} onChange={(e) => M(num(e.target.value, 59))} /></label>
        <label>Giây<input type="number" min="0" max="59" value={sec} onChange={(e) => Sx(num(e.target.value, 59))} /></label>
      </div>
      <div className="clock-chips">
        {[1, 3, 5, 10, 15, 20, 25, 30, 45, 60, 90].map((v) => (
          <button key={v} aria-pressed={seconds === v * 60} onClick={() => { H(Math.floor(v / 60)); M(v % 60); Sx(0); }}>{v < 60 ? v + "′" : format(v * 60000)}</button>
        ))}
      </div>
      <label>Âm thanh khi hết giờ
        <span className="clock-row">
          <select value={sound} onChange={(e) => So(e.target.value as Sound)}>{SOUNDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <button onClick={() => ring(sound, volume)}>🔊 Nghe thử</button>
        </span>
      </label>
      <label>Âm thanh khi đang chạy
        <span className="clock-row">
          <select value={running} onChange={(e) => R(e.target.value as Ambient)}>{AMBIENTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <button onClick={() => [12, 11, 10, 3].forEach((s, k) => setTimeout(() => pulse(running, s, volume), k * 1000))}>🔊 Thử</button>
        </span>
      </label>
      <label>Âm lượng {Math.round(volume * 100)}%
        <input type="range" min="0" max="1" step="0.05" value={volume} onChange={(e) => V(+e.target.value)} />
      </label>
      <label>Kích cỡ trên slide
        <select value={size} onChange={(e) => Sz(e.target.value as "small")}>
          <option value="small">Nhỏ · góc phải trên</option>
          <option value="medium">Vừa · giữa trang</option>
          <option value="large">Lớn</option>
          <option value="full">Toàn màn hình</option>
        </select>
      </label>
      <label className="clock-check"><input type="checkbox" checked={label} onChange={(e) => L(e.target.checked)} /> Hiện tên hoạt động</label>
      <button className="clock-add" onClick={() => insert([item()])}>＋ Thêm đồng hồ {format(seconds * 1000)}</button>
      <small>Khi trình chiếu: bấm đồng hồ để chạy/tạm dừng; rê chuột vào đồng hồ để −1′ / +1′ / ✎ đặt giờ / ↺ / 🔇. Cùng tên và cùng thời lượng thì giữ thời gian khi chuyển trang.</small>
    </div>
  );
}
