import { useState, useEffect } from "react";
import type { Item } from "./deck";
const example = `<svg viewBox="0 0 300 100" xmlns="http://www.w3.org/2000/svg">
  <rect x="4" y="4" width="292" height="92" rx="24" fill="#500cbc"/>
  <circle cx="48" cy="50" r="26" fill="#ffbc38"/>
  <path d="M36 50l9 9 16-19" fill="none" stroke="#191438" stroke-width="6"/>
  <text x="92" y="62" font-family="Arial" font-size="32" font-weight="bold" fill="white">Ghi nhớ</text>
</svg>`;
const tags = new Set(
  "svg path g circle ellipse rect line polyline polygon text tspan title desc defs linearGradient radialGradient stop clipPath".split(
    " ",
  ),
);
const attrs = new Set(
  "xmlns viewBox preserveAspectRatio id d x y dx dy x1 y1 x2 y2 cx cy r rx ry fx fy width height points fill fill-rule fill-opacity stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset opacity color transform font-family font-size font-weight font-style text-anchor dominant-baseline letter-spacing offset stop-color stop-opacity gradientUnits gradientTransform clip-path clip-rule".split(
    " ",
  ),
);
export function parseVector(code: string): Item {
  if (code.length > 150000 || /<!DOCTYPE|<\?xml-stylesheet/i.test(code))
    throw Error("Chỉ dùng SVG tĩnh dưới 150.000 ký tự.");
  const doc = new DOMParser().parseFromString(code, "image/svg+xml"),
    svg = doc.documentElement;
  if (svg.tagName !== "svg" || doc.querySelector("parsererror"))
    throw Error("Kiểm tra lại cặp thẻ <svg> và </svg>.");
  const nodes = doc.querySelectorAll("*");
  if (nodes.length > 1500) throw Error("Tối đa 1.500 phần tử.");
  for (const el of nodes) {
    if (
      !tags.has(el.tagName) ||
      (el.namespaceURI && el.namespaceURI !== "http://www.w3.org/2000/svg")
    )
      throw Error("Không hỗ trợ thẻ " + el.tagName);
    for (const a of Array.from(el.attributes)) {
      if (
        !attrs.has(a.name) ||
        (a.name === "xmlns" && a.value !== "http://www.w3.org/2000/svg") ||
        /[\\]|\/\*/.test(a.value) ||
        (/url\s*\(/i.test(a.value) && !/^url\(#[a-zA-Z0-9_-]+\)$/.test(a.value))
      )
        throw Error("Thuộc tính không hỗ trợ: " + a.name);
    }
  }
  const b = svg
    .getAttribute("viewBox")
    ?.trim()
    .split(/[ ,\s]+/)
    .map(Number) ?? [
    0,
    0,
    parseFloat(svg.getAttribute("width") || ""),
    parseFloat(svg.getAttribute("height") || ""),
  ];
  if (b.length !== 4 || !b.every(Number.isFinite) || b[2] <= 0 || b[3] <= 0)
    throw Error("Cần viewBox hoặc width và height hợp lệ.");
  const scale = Math.min(540 / b[2], 350 / b[3]),
    w = b[2] * scale,
    h = b[3] * scale;
  if (Math.min(w, h) < 1) throw Error("Tỉ lệ hình quá dài.");
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  svg.setAttribute("viewBox", b.join(" "));
  svg.setAttribute("width", String(w * 2));
  svg.setAttribute("height", String(h * 2));
  const data = new TextEncoder().encode(svg.outerHTML);
  let raw = "";
  for (let j = 0; j < data.length; j += 8192)
    raw += String.fromCharCode(...data.slice(j, j + 8192));
  return {
    svgCode: code,
    image: "data:image/svg+xml;base64," + btoa(raw),
    w,
    h,
    x: 640 - w / 2,
    y: 360 - h / 2,
    name: "SVG tùy chỉnh",
  };
}
export default function SvgCode({
  insert,
  selected,
  replace,
}: {
  insert: (v: Item[]) => void;
  selected?: Item;
  replace: (v: Item) => void;
}) {
  const [code, C] = useState(example),
    [error, E] = useState(""),
    [preview, V] = useState<Item>();
  useEffect(() => {
    V(undefined);
    E("");
    const timer = setTimeout(() => {
      try {
        V(parseVector(code));
      } catch (e) {
        E((e as Error).message);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [code]);
  return (
    <div className="ss-code">
      <strong>Tạo bằng mã SVG</strong>
      <small>Dán SVG tĩnh. Dùng thuộc tính trực tiếp cho màu và nét vẽ.</small>
      <div>
        <button onClick={() => C(example)}>Mẫu</button>{" "}
        {selected?.svgCode && (
          <button onClick={() => C(selected.svgCode!)}>Lấy mã lớp chọn</button>
        )}
      </div>
      <textarea
        aria-label="Mã SVG"
        spellCheck={false}
        value={code}
        onChange={(e) => C(e.target.value)}
      />
      {error && <small role="alert">{error}</small>}
      {preview && <img alt="Xem trước SVG" src={preview.image} />}
      <button
        className="ss-primary"
        disabled={!preview}
        onClick={() => preview && insert([preview])}
      >
        ＋ Chèn SVG
      </button>
      {selected?.svgCode && preview && (
        <button
          onClick={() => {
            const k = Math.min(selected.w / preview.w, selected.h / preview.h);
            replace({
              ...selected,
              image: preview.image,
              svgCode: code,
              w: preview.w * k,
              h: preview.h * k,
            });
          }}
        >
          Cập nhật lớp đang chọn
        </button>
      )}
    </div>
  );
}
