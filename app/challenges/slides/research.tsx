import { searchTerms } from "./search-terms";
import { useRef, useState, useEffect } from "react";
import type { Item } from "./deck";
import "./research.css";
type Result = {
  title: string;
  credit: string;
  source: string;
  image: string;
  thumb: string;
  video?: string;
  youtube?: string;
};
const examples = [
  ["Quạt điện","fan"],["Tua-bin gió","wind turbine"],
  ["Robot", "robot"],
  ["Sao Hỏa", "Mars rover"],
  ["Bánh răng", "gears"],
  ["Cảm biến", "sensor"],
  ["Vệ tinh", "satellite"],
];
function youtube(q: string): Result | undefined {
  try {
    const u = new URL(q),
      host = u.hostname.replace(/^(www\.|m\.)/, "");
    const id =
      host === "youtu.be"
        ? u.pathname.slice(1)
        : host === "youtube.com"
          ? u.searchParams.get("v") ||
            u.pathname.match(/^\/(shorts|embed)\/([\w-]+)/)?.[2]
          : null;
    if (!id || !/^[-\w]{11}$/.test(id)) return;
    const image = "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg";
    return {
      youtube: id,
      title: "Video YouTube",
      credit: "YouTube",
      source: "https://www.youtube.com/watch?v=" + id,
      thumb: image,
      image,
    };
  } catch {
    return;
  }
}
export function Player({
  media,
}: {
  media: Pick<Result, "video" | "youtube" | "title">;
}) {
  return media.youtube && /^[\w-]{11}$/.test(media.youtube) ? (
    <iframe
      title={media.title}
      src={"https://www.youtube-nocookie.com/embed/" + media.youtube}
      allowFullScreen
    />
  ) : (
    <video src={media.video} controls playsInline preload="metadata" />
  );
}
async function picture(m: Result) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src =
    m.image.startsWith("/slides/")||m.credit.startsWith("Wikimedia Commons")
      ? m.image
      : "/challenges/slides/media?poster=" + encodeURIComponent(m.image);
  const film = !!(m.video || m.youtube);
  try {
    await img.decode();
  } catch {
    if (!film) throw Error();
  }
  const canvas = document.createElement("canvas");
  const factor = Math.min(
    1,
    1400 / Math.max(img.naturalWidth, img.naturalHeight),
  );
  canvas.width = film
    ? 800
    : Math.max(1, Math.round(img.naturalWidth * factor));
  canvas.height = film
    ? 450
    : Math.max(1, Math.round(img.naturalHeight * factor));
  const ctx = canvas.getContext("2d")!;
  if (img.naturalWidth) {
    const scale = Math.max(
        canvas.width / img.naturalWidth,
        canvas.height / img.naturalHeight,
      ),
      w = scale * img.naturalWidth,
      h = scale * img.naturalHeight;
    ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  } else {
    ctx.fillStyle = "#171635";
    ctx.fillRect(0, 0, 800, 450);
  }
  if (film) {
    ctx.fillStyle = "#191438db";
    ctx.beginPath();
    ctx.arc(400, 225, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "white";
    ctx.beginPath();
    ctx.moveTo(387, 201);
    ctx.lineTo(425, 225);
    ctx.lineTo(387, 249);
    ctx.fill();
    ctx.font = "bold 22px Arial";
    ctx.fillText(m.credit, 24, 419);
  }
  const k = Math.min(740 / canvas.width, 456 / canvas.height),
    w = k * canvas.width,
    h = k * canvas.height;
  return {
    x: 640 - w / 2,
    y: 360 - h / 2,
    w,
    h,
    name: m.title,
    image: canvas.toDataURL(
      m.image.endsWith(".png") ? "image/png" : "image/jpeg",
      0.9,
    ),
    source: m.source,
    credit: m.credit,
    video: m.video,
    youtube: m.youtube,
  };
}
export default function Research({
  insert,
  active,
}: {
  active: boolean;
  insert: (i: Item) => void;
}) {
  const [query, Q] = useState("robot"),
    [type, T] = useState("wiki"),
    [results, R] = useState<Result[]>([]),
    [focus, F] = useState<Result>(),
    [message, M] = useState(""),
    [busy, B] = useState(false);
  const request = useRef<AbortController | null>(null),
    add = useRef(insert);
  useEffect(() => {
    add.current = insert;
  }, [insert]);
  useEffect(() => () => request.current?.abort(), []);
  async function search(keyword: string, mode = type) {
    const original = keyword.trim();
    const q = mode==="vi"||/^https?:/i.test(original) ? original : searchTerms(original);
    if (!q || busy) return;
    request.current?.abort();
    const ctrl = new AbortController();
    request.current = ctrl;
    T(mode);
    Q(original);
    F(undefined);
    R([]);
    M("");
    if (/^https?:/i.test(q)) {
      const link = youtube(q);
      if (link) F(link);
      else M("Hãy dán link YouTube hoặc nhập từ khóa.");
      return;
    }
    M("Đang tìm tư liệu…");
    try {
      const response = await fetch(
        "/challenges/slides/media?type=" + mode + "&q=" + encodeURIComponent(q),
        { signal: ctrl.signal },
      );
      if (!response.ok) throw Error();
      const data: Result[] = await response.json();
      if (ctrl.signal.aborted) return;
      R(data);
      M(
        data.length
          ? ""
          : mode==="vi"?"Chưa có video phù hợp trong kho. Thử liên kết tìm kiếm YouTube bên dưới.":"Chưa có kết quả. Thử từ khóa tiếng Anh hoặc đổi nguồn.",
      );
    } catch {
      if (!ctrl.signal.aborted)
        M("Không kết nối được nguồn này. Thử lại hoặc đổi nguồn.");
    }
  }
  return (
    <div className="rs">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          search(query);
        }}
      >
        <input
          aria-label="Tìm tư liệu"
          placeholder="Tiếng Việt hoặc link YouTube"
          maxLength={300}
          value={query}
          onChange={(e) => Q(e.target.value)}
        />
        <button className="ss-primary" disabled={!query.trim() || busy}>
          Tìm
        </button>
      </form>
      <div>
        {[
          ["vi","Video tiếng Việt"],["wiki", "Ảnh Wiki"],
          ["image", "Ảnh NASA"],
          ["video", "Video NASA"],["wikivideo","Video Wiki"],
        ].map(([key, label]) => (
          <button
            key={key}
            aria-pressed={type === key}
            disabled={busy}
            onClick={() => {
              T(key);
              search(query, key);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {!focus && (
        <div>
          {examples.map(([label, q]) => (
            <button key={q} onClick={() => search(label)}>
              {label}
            </button>
          ))}
        </div>
      )}
      {type!=="vi"&&!query.startsWith("http") && searchTerms(query) !== query && (
        <small>Từ khóa tra cứu · {searchTerms(query)}</small>
      )}
      <small role="status">{message}</small>
      {focus ? (
        <section>
          <button
            disabled={busy}
            onClick={() => {
              F(undefined);
              M("");
            }}
          >
            ‹ Quay lại
          </button>
          {focus.video || focus.youtube ? (
            active ? (
              <Player media={focus} />
            ) : null
          ) : (
            <img src={focus.image} alt={focus.title} />
          )}
          <strong>{focus.title}</strong>
          <a href={focus.source} target="_blank" rel="noreferrer">
            {focus.credit} · Xem nguồn ↗
          </a>
          <small>Kiểm tra quyền sử dụng và ghi công trước khi chia sẻ.</small>
          <button
            disabled={busy}
            className="ss-primary"
            onClick={async () => {
              B(true);
              M("Đang chuẩn bị…");
              try {
                const i = await picture(focus);
                if (!request.current?.signal.aborted) {
                  add.current(i);
                  M("Đã chèn vào slide");
                }
              } catch {
                M("Không tải được ảnh. Hãy thử tư liệu khác.");
              } finally {
                B(false);
              }
            }}
          >
            ＋ Chèn vào slide
          </button>
          {(focus.video || focus.youtube) && (
            <small>
              {focus.video?.startsWith('/slides/')?'Video được nhúng trong PowerPoint.':'Phát trực tuyến khi trình chiếu. PowerPoint dùng ảnh bìa có liên kết.'}
            </small>
          )}
        </section>
      ) : results.length ? (
        <div className="rs-grid">
          {results.map((r, j) => (
            <button key={j} onClick={() => F(r)} title={r.title}>
              <img loading="lazy" alt="" src={r.thumb} />
              <span>
                {r.video ? "▶ " : ""}
                {r.title}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <small>
          Nhấn Tìm hoặc chọn chủ đề. Bạn cũng có thể dán liên kết YouTube vào ô
          tìm kiếm.
        </small>
      )}
      <a
        href={
          "https://www.youtube.com/results?search_query=" +
          encodeURIComponent(query+(type==="vi"?" thuyết minh tiếng Việt":""))
        }
        target="_blank"
        rel="noreferrer"
      >
        Tìm thêm trên YouTube ↗
      </a>
    </div>
  );
}
