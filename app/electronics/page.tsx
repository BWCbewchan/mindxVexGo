"use client";
import { useEffect, useState, useRef } from "react";
import MindxLogo from "../mindx-logo";
import "./lab.css";
import dynamic from "next/dynamic";
const DeviceProgram = dynamic(
  () => import("../online/slides/scratch").then((m) => m.DeviceProgram),
  { ssr: false },
);
import type { mount } from "./scene";

const api = "https://api.vex.com/go/home/blocks/";
const brain =
  "https://kb.vex.com/hc/en-us/articles/360048821251-Using-the-VEX-GO-Brain";
const lessons = [
  {
    name: "Động cơ",
    id: 6690,
    en: "Motor",
    port: "Cổng 1",
    bg: "#d9f4ec",
    info: "Động cơ biến điện năng thành chuyển động quay. Đổi chiều và góc quay để quan sát vạch cam trên trục.",
    task: "Quay ngược đúng nửa vòng.",
    why: "Một vòng là 360°. Chọn reverse để đảo chiều và 180° để đi nửa vòng.",
    url: api + "motion.html",
  },
  {
    name: "Cảm biến mắt",
    id: 6695,
    en: "Eye Sensor",
    port: "Cổng xanh ngọc",
    bg: "#dcecff",
    info: "Cảm biến mắt kiểm tra màu của vật ở trước mắt. Thay thẻ màu trong lúc chạy để xem điều kiện đúng hay sai.",
    task: "Chờ thẻ xanh lá rồi đưa đúng thẻ vào.",
    why: "wait until giữ chương trình ở khối chờ cho tới khi màu thẻ trùng với màu đã chọn.",
    url: api + "Eye.html",
  },
  {
    name: "Nút nhấn LED",
    id: 6696,
    en: "LED Bumper",
    port: "Cổng 2",
    bg: "#fce5ce",
    info: "Nút nhấn nhận tín hiệu chạm và có đèn báo. Chạy chương trình rồi nhấn vào nút trên hình để thử.",
    task: "Làm đèn sáng xanh lá sau khi nhấn nút.",
    why: "Nút nhấn là đầu vào. Khi nút được nhấn, chương trình chuyển sang lệnh đặt màu đèn.",
    url: api + "LED.html",
  },
  {
    name: "Nam châm",
    id: 6702,
    en: "Electromagnet",
    port: "Cổng 3",
    bg: "#eee5ff",
    info: "Nam châm điện có thể nhấc đĩa kim loại. Chạy lần lượt hai lệnh để thử gắp và thả đĩa.",
    task: "Gắp đĩa lên rồi thả xuống.",
    why: "Chạy boost để hút đĩa, sau đó đổi sang drop và chạy lần nữa để thả.",
    url: api + "magnet.html",
  },
  {
    name: "Brain và pin",
    id: 6685,
    en: "Brain + Battery",
    port: "Cổng cam",
    bg: "#ffedbd",
    info: "Pin cấp nguồn cho Brain. Motor, LED Bumper và nam châm dùng cổng 1–4. Mắt có cổng riêng màu xanh ngọc.",
    task: "Chọn đúng cổng cho pin và cảm biến mắt.",
    why: "Nối pin vào cổng màu cam và Eye Sensor vào cổng xanh ngọc ở cùng phía của Brain.",
    url: brain,
  },
  {
    name: "Công tắc",
    id: 6687,
    en: "Switch",
    port: "Pin → Switch → Motor",
    bg: "#dfe8f1",
    info: "Công tắc nối trực tiếp pin với động cơ. Thử các vị trí của cần gạt để đổi chiều hoặc dừng trục, không cần lập trình.",
    task: "Chạy chiều thuận, dừng rồi đảo chiều.",
    why: "Thử lần lượt +, 0 và −. Đây là điều khiển trực tiếp, không cần Brain.",
    url: "https://kb.vex.com/hc/en-us/articles/360048330992-Using-the-VEX-GO-Switch",
  },
];
const explore = [
  [
    "Góc quay và chiều quay",
    "Lệnh spin for quay thêm một góc tính từ vị trí hiện tại. Đồng hồ cộng góc thuận và trừ góc ngược.",
    "Chạy thuận 90° hai lần rồi chạy ngược 180°. Vạch cam trở về đâu?",
  ],
  [
    "Điều kiện đúng và sai",
    "Khối eye detects trả về đúng hoặc sai. Khi chưa đúng, wait until tiếp tục chờ. Thẻ mô phỏng giả định vật ở trong tầm nhìn.",
    "Đặt thẻ đỏ trước khi chạy lệnh chờ xanh lá. Đổi thẻ khi chương trình đang chạy.",
  ],
  [
    "Đầu vào và đầu ra",
    "Trạng thái nhấn là dữ liệu đầu vào. Màu đèn là đầu ra. Chương trình này chỉ kiểm tra nút cho tới lần nhấn đầu tiên.",
    "Đổi màu lệnh, chạy lại, sau đó nhấn nút. Đèn thay đổi vào thời điểm nào?",
  ],
  [
    "Trạng thái nam châm",
    "boost bật lực hút để giữ đĩa. Đổi lựa chọn trên khối chưa làm đĩa rơi, vì lệnh drop cần được chạy.",
    "Gắp đĩa, đổi sang drop nhưng khoan bấm Chạy. Quan sát trước và sau khi chạy.",
  ],
  [
    "Nguồn điện và tín hiệu",
    "Pin cấp điện. Brain thực thi chương trình, nhận tín hiệu cảm biến và điều khiển thiết bị. Số cổng hiển thị ở các bài là ví dụ cấu hình.",
    "Tìm hai cổng màu trên hình Brain, rồi đối chiếu với cổng đánh số trên bộ thật.",
  ],
  [
    "Điều khiển trực tiếp",
    "Switch nằm giữa pin và động cơ. Cần gạt quyết định chiều quay. Muốn robot tự phản ứng theo cảm biến, hãy dùng Brain và chương trình.",
    "So sánh thao tác dừng bằng tay với lệnh quay đúng 90° trong bài Động cơ.",
  ],
];
const picture = (id: number) =>
  "/assembly/parts/269-" + id + "-000/preview.png";
const colors = ["red", "green", "blue"];
const vi = ["đỏ", "xanh lá", "xanh dương"];
const ink = ["#f14d4d", "#19af68", "#3483f5"];
const key = "mindx-go-lab-v1";
function choice(
  label: string,
  options: string[],
  index: number,
  set: (i: number) => void,
) {
  return (
    <select
      aria-label={label}
      value={index}
      onChange={(e) => set(Number(e.target.value))}
    >
      {options.map((x, i) => (
        <option key={x} value={i}>
          {x}
        </option>
      ))}
    </select>
  );
}
export default function Electronics() {
  const [done, save] = useState<number[]>([]);
  const [embedded, embed] = useState(false);
  const [panels, setPanels] = useState([{ id: 0, i: 0, port: 1, revision: 0 }]);
  const seq = useRef(0);
  const [adding, setAdding] = useState(false);
  const i = panels[0].i;
  const smart = (n: number) => [0, 2, 3].includes(n);
  function available(index: number) {
    return [1, 2, 3, 4].filter(
      (port) => !panels.some((p, k) => k !== index && p.port === port),
    );
  }
  function canPick(n: number, index: number) {
    return smart(n)
      ? available(index).length > 0
      : !panels.some((p, k) => p.i === n && k !== index);
  }
  function choose(n: number, index: number) {
    if (!canPick(n, index)) return;
    const copy = [...panels],
      free = available(index);
    const preferred = [1, 0, 2, 3, 0, 0][n];
    copy[index] = {
      id: ++seq.current,
      i: n,
      port: smart(n) ? (free.includes(preferred) ? preferred : free[0]) : 0,
      revision: 0,
    };
    setPanels(copy);
    setAdding(false);
  }
  useEffect(() => {
    embed(window.parent !== window);
  }, []);

  useEffect(() => {
    try {
      const ids = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(ids))
        save(lessons.map((x) => x.id).filter((n) => ids.includes(n)));
    } catch {}
  }, []);
  const lesson = lessons[i];
  useEffect(() => {
    if (done.length)
      try {
        localStorage.setItem(key, JSON.stringify(done));
      } catch {}
  }, [done]);
  useEffect(() => {
    if (window.innerWidth > 850) return;
    document
      .querySelector(".goLearn nav [aria-pressed=true]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [i]);
  return (
    <main className="goLearn">
      {!embedded && (
        <header>
          <div>
            <a href="/" aria-label="Trang chủ">
              <MindxLogo />
            </a>
            <b>VEX GO</b>
            <a href="/blocky">RoboCode ↗</a>
          </div>
        </header>
      )}
      <div className="goWrap">
        <div className="goHead">
          <h1>Khám phá thiết bị điện tử</h1>
          <div>
            <strong>
              {done.length}/{lessons.length}
            </strong>{" "}
            thử thách
            <progress
              aria-label="Hoàn thành"
              max={lessons.length}
              value={done.length}
            />
          </div>
        </div>
        {panels.length === 1 && (
          <nav aria-label="Chọn thiết bị">
            {lessons.map((l, n) => (
              <button
                key={l.id}
                aria-pressed={n === i}
                disabled={!canPick(n, 0)}
                onClick={() => {
                  if (n !== i) choose(n, 0);
                }}
              >
                <img style={{ background: l.bg }} src={picture(l.id)} alt="" />
                {l.name}
                {done.includes(l.id) && <em>✓</em>}
              </button>
            ))}
          </nav>
        )}
        <div className="goAdd">
          <button aria-expanded={adding} onClick={() => setAdding(!adding)}>
            {adding ? "Đóng danh sách" : "+ Thêm thiết bị"}
          </button>
          <span>
            Chỉnh trực tiếp trên khối lệnh. Mỗi thiết bị chạy độc lập.
          </span>
        </div>
        {adding && (
          <div className="goPicker">
            {lessons.map((l, n) => (
              <button
                key={n}
                disabled={!canPick(n, panels.length)}
                onClick={() => choose(n, panels.length)}
              >
                <img width="40" src={picture(l.id)} alt="" />
                {l.name}
              </button>
            ))}
          </div>
        )}
        <div className={panels.length > 1 ? "goMulti" : ""}>
          {panels.map((panel, k) => (
            <div key={panel.id} className="goSlot">
              {panels.length > 1 && (
                <div className="goSlotTop">
                  <b>
                    {lessons[panel.i].name}{" "}
                    {panel.port ? "· Cổng " + panel.port : ""}
                  </b>
                  <button
                    aria-label={"Bỏ " + lessons[panel.i].name}
                    onClick={() =>
                      setPanels(panels.filter((p) => p.id !== panel.id))
                    }
                  >
                    Bỏ ×
                  </button>
                </div>
              )}
              <Lab
                key={panel.revision}
                i={panel.i}
                socket={panel.port}
                ports={available(k)}
                setSocket={(port) =>
                  setPanels(
                    panels.map((p, n) => (k === n ? { ...p, port } : p)),
                  )
                }
                reset={() =>
                  setPanels(
                    panels.map((p, n) =>
                      n === k ? { ...p, revision: p.revision + 1 } : p,
                    ),
                  )
                }
                finish={() =>
                  save((old) =>
                    old.includes(lessons[panel.i].id)
                      ? old
                      : [...old, lessons[panel.i].id],
                  )
                }
                next={
                  panels.length === 1
                    ? () => choose((i + 1) % lessons.length, 0)
                    : undefined
                }
              />
            </div>
          ))}
        </div>
        <div className="goBottom">
          <span>Mô phỏng trên web · Không kết nối phần cứng</span>
          <a href={lesson.url} target="_blank" rel="noreferrer">
            Tài liệu VEX · {lesson.en} ↗
          </a>
        </div>
      </div>
    </main>
  );
}
function Lab({
  i,
  reset,
  finish,
  next,
  socket,
  ports,
  setSocket,
}: {
  i: number;
  reset: () => void;
  finish: () => void;
  next?: () => void;
  socket: number;
  ports: number[];
  setSocket: (p: number) => void;
}) {
  const l = lessons[i],
    [a, A] = useState(i === 5 ? 1 : 0),
    [b, B] = useState(0),
    [card, Card] = useState(-1);
  const [state, S] = useState("idle"),
    [held, H] = useState(false),
    [light, L] = useState(-1),
    [pass, P] = useState(false),
    [stage, T] = useState(0);
  const [angle, R] = useState(0),
    [target, G] = useState(0);
  const host = useRef<HTMLDivElement>(null),
    view = useRef<ReturnType<typeof mount> | null>(null);
  const [mode, setMode] = useState("loading"),
    [attempt, retry] = useState(0);
  const hit = useRef(() => {});
  useEffect(() => {
    hit.current = press;
    view.current?.update({ a, angle, light, held, card });
  });
  useEffect(() => {
    let active = true;
    import("./scene")
      .then(({ mount }) => {
        if (!active || !host.current) return;
        view.current = mount(
          host.current,
          l.id,
          () => setMode("3d"),
          () => setMode("error"),
          () => hit.current(),
        );
      })
      .catch(() => {
        if (active) setMode("error");
      });
    return () => {
      active = false;
      view.current?.dispose();
      view.current = null;
    };
  }, [attempt, l.id]);
  const running = state === "run";
  const [amount, setAmount] = useState("90"),
    [unit, setUnit] = useState(0);
  const degrees = Number(amount) * (unit ? 360 : 1);
  const valid =
    Number.isFinite(degrees) &&
    (unit === 1 || Number.isInteger(degrees)) &&
    degrees >= 1 &&
    degrees <= 3600;
  const values =
    i === 0 ? ["forward", "reverse"] : i === 3 ? ["boost", "drop"] : colors;
  const deviceName = i === 0 ? "motor" : "bumper";
  function result(ok: boolean) {
    S(ok ? "success" : "retry");
    if (ok) {
      P(true);
      finish();
    }
  }
  useEffect(() => {
    if (!running || i !== 0) return;
    const start = performance.now(),
      from = angle,
      duration = Math.abs(target - from) * 7;
    let frame = 0;
    function tick(t: number) {
      const p = Math.min(1, Math.max(0, (t - start) / duration));
      const travel =
        p < 0.15
          ? (p * p) / 0.255
          : p > 0.85
            ? 1 - ((1 - p) * (1 - p)) / 0.255
            : (p - 0.075) / 0.85;
      R(Number((from + (target - from) * travel).toFixed(2)));
      if (p < 1) frame = requestAnimationFrame(tick);
      else result(a === 1 && degrees === 180);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, running]);
  function detect(c: number) {
    if (c === a) {
      L(c);
      result(a === 1);
    }
  }
  function run() {
    if (running) {
      S("idle");
      return;
    }
    if (i === 0) {
      G(angle + (a ? -1 : 1) * degrees);
      S("run");
    }
    if (i === 1) {
      L(-1);
      S("run");
      detect(card);
    }
    if (i === 2) {
      L(-1);
      S("run");
    }
    if (i === 3) {
      H(!a);
      if (a) result(held);
      else S("lift");
    }
    if (i === 4) result(a === 1 && b === 2);
  }
  function change(n: number) {
    A(n);
    S("idle");
    L(-1);
  }
  function press() {
    if (running) {
      L(a);
      result(a === 1);
    } else S("press");
  }
  const port = ["Cổng 1", "Cam", "Xanh ngọc"];
  const readout = [
    angle + "°",
    card < 0 ? "Chưa có thẻ" : "Thẻ " + vi[card],
    light < 0 ? "Đèn tắt" : "Đèn " + vi[light],
    held ? "Đang giữ đĩa" : "Đĩa ở dưới",
    state === "success" ? "Đúng cổng" : "Thử nối dây",
    ["Quay thuận", "Dừng", "Quay ngược"][a],
  ][i];
  const msg =
    state === "success"
      ? "Chính xác! " + l.why
      : state === "retry"
        ? "Thử lại nhé. " + l.why
        : state === "lift"
          ? "Đã hút đĩa. Đổi sang drop rồi chạy lại."
          : state === "press"
            ? "Bấm Chạy trước, sau đó nhấn nút trên hình."
            : running
              ? [
                  "Trục đang quay…",
                  card < 0
                    ? "Chọn một thẻ màu bên dưới cảm biến."
                    : "Sai màu · Chương trình vẫn đang chờ.",
                  "Đang chờ con nhấn nút trên hình.",
                ][i]
              : l.task;
  return (
    <div className="goDesk">
      <section className="goScene" style={{ backgroundColor: l.bg }}>
        <div className="goTop">
          <span>{socket ? "Cổng " + socket : l.port}</span>
          <button
            onClick={reset}
            aria-label="Đặt lại thí nghiệm"
            title="Đặt lại"
          >
            ↺
          </button>
        </div>
        <div ref={host} className="goCanvas" aria-label="Mô hình 3D" />
        {mode === "3d" ? (
          <div className="goView">
            <button onClick={() => view.current?.home()}>
              3D · Đặt lại góc
            </button>
            <span>Kéo xoay · Cuộn để thu phóng</span>
          </div>
        ) : (
          <div className={"goDevice d" + i}>
            <img alt={l.en} src={picture(l.id)} />
            {i === 0 && (
              <div className="goAxis">
                <div style={{ transform: "rotate(" + angle + "deg)" }}>
                  <i />
                </div>
              </div>
            )}
            {i === 1 && card >= 0 && (
              <div className="goCard" style={{ background: ink[card] }} />
            )}
            {i === 2 && (
              <button
                className="goPress"
                onClick={press}
                style={{
                  boxShadow: light >= 0 ? "0 0 36px 18px " + ink[light] : "",
                  background: light >= 0 ? ink[light] : undefined,
                }}
              >
                Nhấn
              </button>
            )}
            {i === 3 && <div className={"goDisc " + (held ? "up" : "")} />}
            {i === 4 && <img alt="Battery" src={picture(6686)} />}
            {i === 5 && (
              <div
                className="goWheel"
                style={{
                  animationDirection: a === 2 ? "reverse" : "normal",
                  animationPlayState: a === 1 ? "paused" : "running",
                }}
              >
                ✣
              </div>
            )}
          </div>
        )}
        {mode !== "3d" && (
          <button
            className="goRetry"
            disabled={mode === "loading"}
            onClick={() => {
              setMode("loading");
              retry((n) => n + 1);
            }}
          >
            {mode === "loading" ? "Đang tải 3D…" : "Đang ở 2D · Thử lại 3D"}
          </button>
        )}
        <div className="goMeter">
          {i === 2 && mode === "3d" && (
            <button className="goTouch" onClick={press}>
              Nhấn
            </button>
          )}
          {i === 1 && (
            <div>
              {vi.map((v, n) => (
                <button
                  key={v}
                  aria-pressed={card === n}
                  onClick={() => {
                    Card(n);
                    if (running) detect(n);
                  }}
                  style={{ background: ink[n] }}
                >
                  Thẻ {v}
                </button>
              ))}
            </div>
          )}
          <strong>{readout}</strong>
        </div>
      </section>
      <section className="goPanel">
        <small>VEX GO &nbsp; / &nbsp; {l.en}</small>
        <h2>{l.name}</h2>
        <p>{l.info}</p>
        <div className="goCode">
          <fieldset disabled={running}>
            {i < 4 && (
              <DeviceProgram
                lesson={i}
                device={choice(
                  "Cổng thiết bị",
                  ports.map((n) => deviceName + " " + n),
                  ports.indexOf(socket),
                  (n) => {
                    setSocket(ports[n]);
                    S("idle");
                  },
                )}
                parameter={choice(
                  ["Chiều quay", "Màu cần tìm", "Màu đèn", "Nam châm"][i],
                  values,
                  a,
                  change,
                )}
                amount={
                  <input
                    type="number"
                    step="any"
                    aria-label="Góc quay"
                    value={amount}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      S("idle");
                    }}
                  />
                }
                unit={choice("Đơn vị", ["degrees", "turns"], unit, (n) => {
                  setUnit(n);
                  S("idle");
                })}
              />
            )}
            {i === 0 && !valid && (
              <small>
                Nhập số độ nguyên từ 1 đến 3600 hoặc số vòng tương ứng (tối đa
                10 vòng).
              </small>
            )}
            {i === 4 && (
              <>
                <div>Battery → {choice("Cổng pin", port, a, change)}</div>
                <div>
                  Eye Sensor →{" "}
                  {choice("Cổng mắt", port, b, (n) => {
                    B(n);
                    S("idle");
                  })}
                </div>
              </>
            )}
            {i === 5 && (
              <div className="switches">
                {["+", "0", "−"].map((v, n) => (
                  <button
                    key={v}
                    aria-pressed={a === n}
                    onClick={() => {
                      A(n);
                      S("idle");
                      const t =
                        n === 0
                          ? 1
                          : stage === 1 && n === 1
                            ? 2
                            : stage === 2 && n === 2
                              ? 3
                              : 0;
                      T(t);
                      if (t === 3) result(true);
                    }}
                  >
                    {v}
                  </button>
                ))}
              </div>
            )}
          </fieldset>
        </div>
        <div className="goActions">
          {i !== 5 && (
            <button disabled={i === 0 && !valid} onClick={run}>
              {running ? "■  Dừng" : i === 4 ? "Kiểm tra" : "▶  Chạy"}
            </button>
          )}
          {next && <button onClick={next}>Tiếp theo →</button>}
        </div>
        <details>
          <summary>Vì sao thiết bị hoạt động như vậy?</summary>
          <b>{explore[i][0]}</b>
          <p>{explore[i][1]}</p>
          <p>{explore[i][2]}</p>
        </details>
        <aside aria-live="polite">
          <b>{pass ? "✓ Đã hoàn thành" : "Thử thách"}</b>
          <div>{msg}</div>
        </aside>
      </section>
    </div>
  );
}
