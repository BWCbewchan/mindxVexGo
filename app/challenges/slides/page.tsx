"use client";
import { vectorImage } from "./vectors";
import {
  useState,
  useEffect,
  useRef,
  memo,
  type PointerEvent,
  type CSSProperties,
} from "react";
import {
  node,
  path,
  none,
  hidden,
  locked,
  transform,
  bounds,
  arrange,
  duplicate,
  group,
  ungroup,
  toggle,
  canvasToggle,
  type Selection,
} from "./groups";
import Home from "./home";
import {useFormDialog} from "../../components/form-dialog";
import Layers, { Glyph } from "./layers";
import Geometry from "./geometry";
import WindLab from "./wind-lab"
import DeliveryLab from "./delivery-lab"
import {isDeliveryLab} from "./delivery-run"
import WinchLab from "./winch-lab";
import {winchLabSlug} from "./winch-run";
import StudioLabDialog,{StudioModelDialog} from "./studio-tool-dialogs";
import {addStudioLab,labCaption,type LabInsertMode} from "./studio-tools";
import {canAttachWindLab,labPartner,type WindLabPresets} from "./lab-author";
import {downloadEditable} from "./editable-package";
import GearDialog from "./gear-dialog";
import {visiblePresentationPages,nextPresentationPage,safePresentationStart} from "./presentation-pages";
import LessonTimer from "./timer"
import Countdown, { SOUNDS, AMBIENTS, ring, pulse } from "./countdown"
import Assistant from "./assistant";
import Research, { Player } from "./research";
import Elements from "./elements";
import { save, uid, type Info } from "./storage";
import templates from "./templates.json";
import { download, font, type Page, type Item, type Deck } from "./deck";
import "./slides.css";
import "./dock.css";
import "./studio-ui.css";

const labels =
  "Bìa đỏ|Bìa ảnh|Mục tiêu|Khởi động|Khái niệm|Hai cột|Minh họa|Sản phẩm|Nên và không nên|Trích dẫn|Số liệu|Mã nguồn|Quy trình|Biểu đồ|Thư viện|Luyện tập|Thử thách|Trắc nghiệm|Tổng kết|Bài tập|Cảm ơn|Hướng dẫn".split(
    "|",
  );
const starter: Deck = {
  title: "Cảm biến và robot dò line",
  pages: [0, 2, 4, 6, 17, 18, 20].map((n) => templates[n]),
};
const clamp = (v: number, max: number) => Math.max(0, Math.min(v, max));
type Actions = {
  index: number;
  multi: boolean;
  pick: Selection;
  blocked: boolean;
  start: (e: PointerEvent, n: number, resize: boolean) => void;
  edit: (n: number) => void;
};
const warmed=new Set<string>()
function Cad({item,auto}:{item:Item;auto:boolean}){
 const [active,setActive]=useState(auto)
 // Warm the baked 3D pack while the slide is on screen so “Xoay 3D” opens from cache.
 useEffect(()=>{if(item.cad&&["wind","228-2536","228-2560","228-2677","228-3010","228-6480","iq-200mm-travel-wheel","m-semib02","m-semib03"].includes(item.cad)&&!warmed.has(item.cad)){warmed.add(item.cad);void fetch('/slides/cad/'+encodeURIComponent(item.cad)+'.cadp',{priority:'low'} as RequestInit).catch(()=>warmed.delete(item.cad!))}},[item.cad])
 return <div style={{width:'100%',height:'100%',position:'relative'}} onClick={e=>e.stopPropagation()}>
 {active?<iframe title="Kéo xoay 3D" data-cad={item.cad} style={{width:'100%',height:'100%',border:0}} src={'/slides/cad.html#'+encodeURIComponent(item.cad!)}/>:<img style={{width:'100%',height:'100%',objectFit:'contain'}} src={item.image} alt=""/>}
 {!auto&&<button style={{position:'absolute',bottom:0,right:0,fontSize:'1.2cqw',background:'#ede8ff',color:'#401485'}} onPointerDown={e=>e.stopPropagation()} onClick={()=>setActive(!active)}>{active?'Đóng 3D':'↻ Xoay 3D'}</button>}
 </div>
}
const Surface = memo(function Surface({
  page,
  actions,
  play = false,
  onLaunchLab,
}: {
  page: Page;
  actions?: Actions;
  play?: boolean;
  onLaunchLab?:()=>void;
}) {
  return (
    <div
      className="ss-paper"
      style={{ background: page.bg }}
      onPointerDown={(e) => actions?.start(e, -1, false)}
    >
      {page.items.map((i, n) =>
        hidden(i) ? null : (
          <div
            key={n}
            className={
              actions?.index === n
                ? "ss-picked"
                : actions?.multi && actions.pick.ids.includes(n)
                  ? "ss-multi"
                  : ""
            }
            onPointerDown={(e) => actions?.start(e, n, false)}
            onDoubleClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && !e.shiftKey) actions?.edit(n);
            }}
            style={{
              position: "absolute",
              pointerEvents: locked(i) ? "none" : undefined,
              left: i.x / 12.8 + "%",
              top: i.y / 7.2 + "%",
              width: i.w / 12.8 + "%",
              height: i.h / 7.2 + "%",
              background: i.fill,
              borderRadius: i.circle ? "50%" : i.round ? "1.4cqw" : 0,
              color: i.color,
              fontFamily: font(i),
              fontWeight: i.bold ? 700 : 400,
              fontSize: (i.size || 24) / 12.8 + "cqw",
              textAlign: i.align as CSSProperties["textAlign"],
              justifyContent: i.middle ? "center" : "start",
            }}
          >
            {play&&i.labLaunch&&onLaunchLab ? <button type="button" className="ss-embedded-lab-button" onClick={e=>{e.stopPropagation();onLaunchLab()}}>{i.text}</button> : i.countdown ? <Countdown item={i} live={!!play} /> : play && (i.video || i.youtube) ? (
              <div className="rs-play" onClick={(e) => e.stopPropagation()}>
                <Player
                  media={{
                    title: i.name || "Video",
                    youtube: i.youtube,
                    video: i.video,
                  }}
                />
              </div>
            ) : play && i.source?.startsWith("https://") ? (
              <a
                style={{ height: "100%" }}
                href={i.source}
                onClick={(e) => e.stopPropagation()}
                target="_blank"
                rel="noreferrer"
              >
                <img src={i.image} alt={i.name} />
              </a>
            ) : i.cad && (play||actions) ? <Cad key={i.cad} item={i} auto={!!play&&!!page.demo}/> : i.image ? (
              <img draggable={false} src={i.image} alt="" />
            ) : i.slot ? (
              <span>＋ Thêm ảnh</span>
            ) : (
              i.text
            )}
            {actions?.index === n && !locked(i) && (
              <i onPointerDown={(e) => actions.start(e, n, true)} />
            )}
          </div>
        ),
      )}
      {actions &&
        actions.pick.ids.length > 0 &&
        actions.index === -1 &&
        (() => {
          const { x, y, w, h } = bounds(page.items, actions.pick.ids);
          return (
            <div
              className="ss-picked ss-group-box"
              style={{
                position: "absolute",
                pointerEvents: "none",
                left: x / 12.8 + "%",
                top: y / 7.2 + "%",
                width: w / 12.8 + "%",
                height: h / 7.2 + "%",
              }}
            >
              {!actions.blocked && (
                <i
                  style={{ pointerEvents: "auto", touchAction: "none" }}
                  onPointerDown={(e) =>
                    actions.start(e, actions.pick.ids[0], true)
                  }
                />
              )}
            </div>
          );
        })()}
    </div>
  );
});
type Snap = { deck: Deck; at: number };
function Trial(){
 const [state,S]=useState("READY")
 useEffect(()=>{
 const send=()=>document.querySelector<HTMLIFrameElement>('.ss-show iframe[data-cad="wind"]')?.contentWindow?.postMessage(state,location.origin)
 send()
 const timer=setInterval(send,600)
 return ()=>clearInterval(timer)
 },[state])
 return <section className="teach" onClick={e=>e.stopPropagation()}>
 <span>Thử logic · Brain <b>{state}</b> · Motor {state==="RUN"?"quay":"dừng"}</span>
 <button disabled={state!=="READY"} onClick={()=>S("RUN")}>Chạm Touch LED</button>
 <button disabled={state!=="RUN"} onClick={()=>S("STOP")}>Nhấn Bumper</button>
 <button onClick={()=>S("READY")}>Chạy lại</button>
 </section>
}
export default function SlidePage() {
  return <Home Studio={Studio} Surface={Surface} starter={starter} />;
}
function Studio({ info, initial, shared }: { shared?:import("./shared").Collaboration; info: Info; initial: Deck }) {
  const [lab,setLab]=useState(false)
  const [labAuthor,openLabAuthor]=useState(false)
  const [modelPicker,openModelPicker]=useState<false|"new"|"replace">(false)
  const [gearDialog,openGear]=useState<false|"new"|"edit">(false)
  const [previewLab,setPreviewLab]=useState(false)
  const {ask:askEditor,dialog:editorDialog}=useFormDialog();
  const [hideSolutions,setHideSolutions]=useState(false)
  const [tab, Z] = useState(0);
  const pending = useRef<Deck | null>(null);
  const [deck, D] = useState(initial),
    [at, A] = useState(0),
    [pick, select] = useState<Selection>(none);
  const [gallery, G] = useState(false),
    [present, P] = useState(false),
    [busy, B] = useState(false);
  const synced=useRef(initial)
  const [writing,W]=useState(false)
  const writingRef=useRef(false)
  const changed=!!shared && deck!==synced.current
  useEffect(()=>{
    if(!shared)return
    if(synced.current!==initial && !changed){
      synced.current=initial;D(initial);A(a=>Math.min(a,initial.pages.length-1));select(none);past.current=[];future.current=[]
    }
    shared.dirty(changed||Boolean(editorDialog)||labAuthor)
    function warn(e:BeforeUnloadEvent){if(changed)e.preventDefault()}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[initial,changed,shared,editorDialog,labAuthor])
  async function publish(){
    if(!shared||writingRef.current)return false
    writingRef.current=true
    W(true)
    try{
      if(!await shared.save(deck))return false
      synced.current=deck
      return true
    }catch{T('Chưa lưu được. Kiểm tra mạng, tên bài và dung lượng ảnh.');return false}
    finally{writingRef.current=false;W(false)}
  }
  const [status, T] = useState("Đã lưu trên máy");
  useEffect(()=>{
    if(!(shared?.draft||shared?.live)||!changed)return;
    const timeout=window.setTimeout(()=>{void publish()},900)
    return ()=>window.clearTimeout(timeout)
    // Only a new local edit or a new saved revision may schedule a save.
    // A failed save must stay visible, not retry over a version conflict.
  },[deck,changed,shared?.draft,shared?.live,shared?.version])
  const past = useRef<Snap[]>([]),
    future = useRef<Snap[]>([]);
  const upload = useRef<HTMLInputElement>(null),
    editor = useRef<HTMLTextAreaElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    ratio: number;
    resize: boolean;
    ids: number[];
    before: Snap;
    changed: boolean;
    click?: Selection;
    pointer: number;
  } | null>(null);
  const page = deck.pages[at],
    count = deck.pages.length,
    list = page.items;
  const first = pick.ids[0],
    chosen = list[first],
    folder = chosen && path(chosen)[pick.depth];
  const singleGroup =
    !!folder && node(list, first, pick.depth).ids.length === pick.ids.length;
  const many = pick.ids.length > 1 && !singleGroup;
  const sel = pick.ids.length === 1 && !folder ? first : -1;
  const blocked = pick.ids.some((j) => locked(list[j]));
  const item =
    sel >= 0 && !blocked && !hidden(list[sel]) ? list[sel] : undefined;
  function S(n: number) {
    select(n < 0 ? none : { ids: [n], depth: path(list[n]).length });
  }
  function choose(s: Selection, multi = false) {
    select(multi ? toggle(list, pick, s) : s);
  }
  function commit(r: ReturnType<typeof arrange>) {
    update({ ...page, items: r.list });
    select(r.selection);
  }
  function combine() {
    if (many && !blocked) commit(group(list, pick));
  }
  function split() {
    if (singleGroup && !blocked)
      commit({ list: ungroup(list, pick), selection: pick });
  }
  function copy() {
    if (pick.ids.length && !blocked) commit(duplicate(list, pick));
  }
  function remove() {
    if (pick.ids.length && !blocked)
      items(
        list.filter((_, j) => !pick.ids.includes(j)),
        -1,
      );
  }
  function edge(front: boolean) {
    if (!chosen || blocked) return;
    const parent = pick.depth
      ? node(list, first, pick.depth - 1).ids
      : list.map((_, j) => j);
    commit(
      arrange(
        list,
        pick,
        front ? Math.max(...parent) + 1 : parent[0],
        pick.ids.map((j) => list[j]),
      ),
    );
  }

  useEffect(() => {
    if(shared)return;
    if (deck === initial && !past.current.length && !future.current.length)
      return;
    let live = true;
    pending.current = deck;
    function persist() {
      pending.current = null;
      save(info, deck)
        .then(() => {
          if (live) T("Đã lưu trên máy");
        })
        .catch(() => {
          if (live) T("Lưu lỗi · Hãy tải PPTX");
        });
    }
    T("Đang lưu…");
    let dirty = true;
    const flush = () => {
      if (dirty) {
        dirty = false;
        persist();
      }
    };
    const id = setTimeout(flush, 350);
    window.addEventListener("pagehide", flush);
    return () => {
      live = false;
      clearTimeout(id);
      window.removeEventListener("pagehide", flush);
    };
  }, [deck, info, initial]);
  useEffect(
    () => () => {
      if (pending.current) void save(info, pending.current).catch(() => {});
    },
    [],
  );
  useEffect(() => {
    document
      .querySelector(".ss-list [aria-current=true]")
      ?.scrollIntoView({ block: "nearest" });
  }, [at]);
  function remember(s: Snap) {
    past.current = [...past.current.slice(-49), s];
    future.current = [];
  }
  function go(n: number) {
    S(-1);
    A(clamp(n, count - 1));
  }
  const visibleInShow=present?visiblePresentationPages(deck.pages,hideSolutions):[];
  const shownIndex=visibleInShow.indexOf(at);
  function showStep(direction:1|-1){
    if(lab)return;
    go(nextPresentationPage(visibleInShow,at,direction));
  }
  function toggleSolutions(){
    const next=!hideSolutions;
    const visible=visiblePresentationPages(deck.pages,next);
    if(!visible.length)return;
    setLab(false);
    go(safePresentationStart(visible,at));
    setHideSolutions(next);
  }
  function undo(redo = false) {
    const s = (redo ? future : past).current.pop();
    if (!s) return;
    (redo ? past : future).current.push({ deck, at });
    D(s.deck);
    A(s.at);
    S(-1);
  }
  function change(pages: Page[], n = at) {
    remember({ deck, at });
    D({ ...deck, pages });
    A(n);
  }
  function update(p: Page) {
    change(deck.pages.map((v, j) => (j === at ? p : v)));
  }
  function items(list: Item[], n = sel) {
    update({ ...page, items: list });
    select(n < 0 ? none : n === sel ? pick : node(list, n));
  }
  function patch(values: Partial<Item>) {
    items(page.items.map((i, j) => (sel === j ? { ...i, ...values } : i)));
  }
  function add(i: Item) {
    items([...page.items, i], page.items.length);
    Z(1);
  }
  async function applyLab(exercise:string,mode:LabInsertMode,minutes:number){
    const preset=mode==="insert"&&exercise.startsWith("wind-")?(await import("./wind-lab-presets.json")).default as WindLabPresets:undefined;
    const next=addStudioLab(deck,at,exercise,mode,uid(),preset,minutes);
    change(next.pages,next.index);S(-1);openLabAuthor(false);
  }
  function closeActiveLab(){
    setLab(false);
    if(previewLab){setPreviewLab(false);P(false);}
  }
  function previewCurrentLab(){
    if(!page.lab)return;
    S(-1);setHideSolutions(false);setPreviewLab(true);P(true);setLab(true);
  }
  function insert(p: Page) {
    const list = deck.pages.slice();
    list.splice(at + 1, 0, p);
    change(list, at + 1);
    S(-1);
    G(false);
  }
  function reorder(from: number, to: number) {
    const list = deck.pages.slice();
    list.splice(to, 0, ...list.splice(from, 1));
    change(list, to);
    S(-1);
  }
  const marquee = useRef<{
    pointer: number;
    left: number;
    top: number;
    rect: DOMRect;
    before: Selection;
    click: Selection;
    append: boolean;
    active: boolean;
  } | null>(null);
  const [frame, showFrame] = useState<CSSProperties>();
  function beginFrame(e: PointerEvent, click: Selection) {
    const space = (e.currentTarget as HTMLElement).closest(
      ".ss-space",
    ) as HTMLElement;
    const rect = space.querySelector(".ss-paper")!.getBoundingClientRect();
    space.setPointerCapture(e.pointerId);
    marquee.current = {
      pointer: e.pointerId,
      left: e.clientX,
      top: e.clientY,
      rect,
      before: pick,
      click,
      append: e.shiftKey,
      active: false,
    };
    e.preventDefault();
  }
  function endFrame(cancel = false) {
    const m = marquee.current;
    if (!m) return;
    if (cancel || !m.active) select(cancel ? m.before : m.click);
    marquee.current = null;
    showFrame(undefined);
  }
  function drawFrame(e: PointerEvent) {
    const m = marquee.current;
    if (!m || m.pointer !== e.pointerId) return;
    const left = Math.min(m.left, e.clientX),
      top = Math.min(m.top, e.clientY),
      width = Math.abs(m.left - e.clientX),
      height = Math.abs(m.top - e.clientY);
    if (!m.active && Math.hypot(width, height) < 4) return;
    m.active = true;
    const space = e.currentTarget.getBoundingClientRect();
    showFrame({ left: left - space.left, top: top - space.top, width, height });
    const x = ((left - m.rect.left) * 1280) / m.rect.width,
      y = ((top - m.rect.top) * 720) / m.rect.height;
    const right = x + (width * 1280) / m.rect.width,
      bottom = y + (height * 720) / m.rect.height;
    const hits = list.flatMap((v, j) =>
      !locked(v) &&
      !hidden(v) &&
      v.x >= x - 1 &&
      v.y >= y - 1 &&
      v.x + v.w <= right + 1 &&
      v.y + v.h <= bottom + 1
        ? [j]
        : [],
    );
    if (m.append) hits.push(...m.before.ids);
    if (!hits.length) {
      select(none);
      return;
    }
    let depth = path(list[hits[0]]).length;
    for (const j of hits) {
      const branch = path(list[j]);
      while (
        depth &&
        branch[depth - 1]?.id !== path(list[hits[0]])[depth - 1].id
      )
        depth--;
    }
    const branches = new Set(
      hits.map((j) => path(list[j])[depth]?.id).filter(Boolean),
    );
    const included = new Set(hits);
    const ids = list.flatMap((v, j) =>
      included.has(j) || branches.has(path(v)[depth]?.id) ? [j] : [],
    );
    select({ ids, depth });
  }
  function start(e: PointerEvent, n: number, resize: boolean) {
    e.stopPropagation();
    if (n < 0) {
      if (e.button === 0 && (e.ctrlKey || e.metaKey || e.shiftKey))
        beginFrame(e, pick);
      else S(-1);
      return;
    }
    const multi = e.shiftKey || e.ctrlKey || e.metaKey;
    const inside = pick.ids.includes(n);
    // A modifier click toggles on release. A drag keeps all selected objects together.
    const click =
      multi && !resize
        ? e.ctrlKey || e.metaKey
          ? canvasToggle(list, pick, n)
          : toggle(list, pick, node(list, n, chosen ? pick.depth : 0))
        : undefined;
    if (
      !resize &&
      e.button === 0 &&
      (e.ctrlKey || e.metaKey) &&
      (!inside || singleGroup)
    ) {
      beginFrame(e, click ?? pick);
      return;
    }
    const drill =
      inside &&
      singleGroup &&
      pick.anchor !== undefined &&
      pick.anchor !== n &&
      click?.ids.includes(n);
    const s =
      resize || (inside && !drill)
        ? pick
        : (click ?? { ...node(list, n), anchor: n });
    if (!inside || resize || drill) select(s);
    if (s.ids.some((j) => locked(list[j]))) {
      if (click) select(click);
      return;
    }
    if (multi) e.preventDefault();
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      ratio: 1280 / target.closest(".ss-paper")!.clientWidth,
      resize,
      ids: s.ids,
      click,
      pointer: e.pointerId,
      before: { deck, at },
      changed: false,
    };
  }
  function move(e: PointerEvent) {
    if (marquee.current) {
      drawFrame(e);
      return;
    }
    const d = drag.current;
    if (!d || d.before.at !== at || e.pointerId !== d.pointer) return;
    const dx = (e.clientX - d.x) * d.ratio,
      dy = (e.clientY - d.y) * d.ratio;
    if (!d.changed) {
      if (Math.hypot(dx, dy) < 3 * d.ratio) return;
      remember(d.before);
      d.changed = true;
    }
    const original = d.before.deck;
    D({
      ...original,
      pages: original.pages.map((v, k) =>
        k === at
          ? { ...v, items: transform(v.items, d.ids, dx, dy, d.resize) }
          : v,
      ),
    });
  }
  const [incoming, receive] = useState<{ file: File; page: number }[]>([]);
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      if (
        present ||
        gallery ||
        (e.target as HTMLElement)?.closest?.(
          "input,textarea,select,[contenteditable=true]",
        )
      )
        return;
      const files = Array.from(e.clipboardData?.files || []).filter((f) =>
        /^image\/(png|jpeg|webp|gif|bmp)$/i.test(f.type),
      );
      if (!files.length) return;
      e.preventDefault();
      receive((q) => [...q, ...files.map((file) => ({ file, page: at }))]);
    }
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [at, present, gallery]);
  const pasteReady = useRef<(i: Item, n: number) => void>(() => {});
  useEffect(() => {
    pasteReady.current = (i, n) => {
      if (n === at) add(i);
    };
  });
  const job = incoming[0];
  useEffect(() => {
    if (!job) return;
    const url = URL.createObjectURL(job.file),
      img = new Image();
    function done() {
      receive((q) => q.slice(1));
    }
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas"),
          ratio = Math.min(1, 2560 / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * ratio));
        canvas.height = Math.max(1, Math.round(img.height * ratio));
        canvas
          .getContext("2d")!
          .drawImage(img, 0, 0, canvas.width, canvas.height);
        const k = Math.min(1, 800 / img.width, 540 / img.height),
          w = img.width * k,
          h = img.height * k;
        pasteReady.current(
          {
            x: 640 - w / 2,
            y: 360 - h / 2,
            w,
            h,
            name: "Ảnh đã dán",
            image: canvas.toDataURL("image/png"),
          },
          job.page,
        );
      } finally {
        done();
      }
    };
    img.onerror = () => {
      alert("Không đọc được ảnh đã dán");
      done();
    };
    img.src = url;
    return () => {
      img.onload = null;
      img.onerror = null;
      URL.revokeObjectURL(url);
    };
  }, [job]);
  function photo(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const box =
          item?.slot || item?.image ? item : { x: 320, y: 100, w: 640, h: 520 };
        const scale = Math.min(box.w / img.width, box.h / img.height),
          w = img.width * scale,
          h = img.height * scale;
        const next = {
          image: img.src,
          x: box.x + (box.w - w) / 2,
          y: box.y + (box.h - h) / 2,
          w,
          h,
        };
        if (box === item)
          items(
            page.items.map((v, j) =>
              j === sel
                ? {
                    ...next,
                    bundle: item?.bundle,
                    groups: item?.groups,
                    name: item?.name,
                  }
                : v,
            ),
          );
        else add(next);
      };
      img.onerror = () => alert("Không đọc được ảnh");
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if(editorDialog||labAuthor)return;
      if(lab){if(e.key==="Escape")closeActiveLab();return}
      if (marquee.current) {
        if (e.key === "Escape") endFrame(true);
        return;
      }
      if (e.key === "Escape") {
        G(false);
        P(false);
        S(-1);
        return;
      }
      if (
        gallery ||
        /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)
      )
        return;
      if (present) {
        if (["ArrowRight", "ArrowDown", " "].includes(e.key)) {
          e.preventDefault();
          showStep(1);
        } else if (["ArrowLeft", "ArrowUp"].includes(e.key)) {e.preventDefault();showStep(-1);}
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo(e.shiftKey);
      }
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && ["g", "d", "a"].includes(key)) {
        e.preventDefault();
        if (key === "g") e.shiftKey ? split() : combine();
        else if (key === "d") copy();
        else select({ ids: list.map((_, j) => j), depth: 0 });
        return;
      }
      if (!chosen || blocked) return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        remove();
      }
      if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        const k = e.shiftKey ? 10 : 1;
        commit({
          list: transform(
            list,
            pick.ids,
            e.key === "ArrowRight" ? k : e.key === "ArrowLeft" ? -k : 0,
            e.key === "ArrowDown" ? k : e.key === "ArrowUp" ? -k : 0,
          ),
          selection: pick,
        });
      }
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  });
  return (
    <div className="ss">
      {editorDialog}
      {labAuthor&&<StudioLabDialog pageNumber={at+1} canOne={!page.lab} canAttach={canAttachWindLab(deck.pages,at)} onApply={applyLab} onClose={()=>openLabAuthor(false)}/>}
      {gearDialog&&<GearDialog initial={gearDialog==="edit"?item?.gearDiagram:undefined} onClose={()=>openGear(false)} onApply={diagram=>{
        if(gearDialog==="edit"&&item?.gearDiagram)patch(diagram);
        else add({x:560,y:175,w:636,h:358,...diagram});
        openGear(false);
      }}/> }
      {modelPicker&&<StudioModelDialog onClose={()=>openModelPicker(false)} onPick={model=>{
        if(modelPicker==="replace"&&item)patch({cad:model.id,image:model.thumb,slot:false});
        else add({x:520,y:185,w:570,h:355,cad:model.id,image:model.thumb,name:model.label});
        openModelPicker(false);
      }}/>}
      <div className="ss-bar">
        <button
          onClick={async () => {
            try {
              if(shared){if(changed&&!await publish())return}
              else await save(info, deck);
              location.hash = "";
            } catch {
              T("Lưu lỗi · Hãy tải PPTX");
            }
          }}
        >
          ‹ Bài của tôi
        </button>
        <input
          aria-label="Tên bài"
          value={deck.title}
          onChange={(e) => D({ ...deck, title: e.target.value })}
        />
        {shared?<button className="ss-primary" disabled={writing||!changed} onClick={publish}>{writing?'Đang lưu…':changed?(shared.draft?'Lưu vào kho riêng':'Lưu bản chung'):(shared.draft?'Đã lưu vào kho riêng · v':'Đã lưu chung · v')+(shared.version+1)}</button>:<small>{status}</small>}
        <Assistant selected={sel} deck={deck} revision={changed||shared?.draft?undefined:shared?.version} at={at} go={go} apply={(d,n)=>{S(-1);change(d.pages,n)}} Surface={Surface}/>
        <button disabled={!past.current.length} onClick={() => undo()}>
          ↶ Hoàn tác
        </button>
        <button disabled={!future.current.length} onClick={() => undo(true)}>
          ↷ Làm lại
        </button>
        <button
          onClick={() => {
            S(-1);
            setHideSolutions(false);
            P(true);
          }}
        >
          ▷ Trình chiếu
        </button>
        <button
          className="ss-primary"
          disabled={busy}
          onClick={async () => {
            B(true);
            try {
              await download(deck);
            } catch {
              alert("Không xuất được PowerPoint. Vui lòng thử lại.");
            } finally {
              B(false);
            }
          }}
        >
          {busy ? "Đang xuất…" : "PPTX tĩnh ↓"}
        </button>
        <button type="button" onClick={()=>{void downloadEditable(deck).catch(error=>T(error instanceof Error?error.message:"Không xuất được gói bài."));}}>Gói chỉnh sửa .mindx ↓</button>
      </div>
      <div className="ss-grid">
        <div className="ss-list">
          <strong>Trang · {count}</strong>
          {deck.pages.map((p, n) => (
            <button
              key={n}
              aria-label={"Trang " + (n + 1)}
              aria-current={n === at}
              onClick={() => go(n)}
              draggable
              onDragStart={(e) =>
                e.dataTransfer.setData("application/x-slide", String(n))
              }
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const value = e.dataTransfer.getData("application/x-slide");
                if (value) reorder(Number(value), n);
              }}
            >
              {n + 1}
              <Surface page={p} />
            </button>
          ))}
          <button onClick={() => G(true)}>＋ Thêm trang</button>
        </div>
        <div className="ss-work">
          <div className="ss-tools">
            <button className="ss-primary" onClick={() => G(true)}>
              ＋ Mẫu MindX
            </button>
            <button
              onClick={() =>
                add({
                  text: "Nhập nội dung",
                  size: 36,
                  bold: true,
                  color:
                    page.bg.toLowerCase() === "#ffffff" ? "#172d49" : "#ffffff",
                  x: 350,
                  y: 300,
                  w: 580,
                  h: 100,
                  align: "center",
                })
              }
            >
              T Văn bản
            </button>
            <button onClick={() => upload.current?.click()}>Ảnh ↑</button>
            <input
              hidden
              type="file"
              ref={upload}
              accept="image/png,image/jpeg"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f && ["image/png", "image/jpeg"].includes(f.type)) photo(f);
                e.target.value = "";
              }}
            />
            {[false, true].map((c) => (
              <button
                key={String(c)}
                onClick={() =>
                  add({
                    x: 520,
                    y: 250,
                    w: c ? 180 : 240,
                    h: 180,
                    fill: "#ff860d",
                    circle: c,
                  })
                }
              >
                {c ? "○ Tròn" : "□ Chữ nhật"}
              </button>
            ))}
          </div>
          <div className="ss-actions-space">
            {chosen ? (
              <div className="ss-selection">
                {blocked ? (
                  <button onClick={() => Z(2)}>Có lớp khóa · Mở lớp</button>
                ) : (
                  <>
                    {!item && <button onClick={() => Z(1)}>Thông số</button>}
                    {many && (
                      <button title="Ctrl+G" onClick={combine}>
                        Nhóm ({pick.ids.length})
                      </button>
                    )}
                    {singleGroup && (
                      <button title="Ctrl+Shift+G" onClick={split}>
                        Tách cụm
                      </button>
                    )}
                    {item && <button onClick={() => Z(1)}>Chỉnh sửa</button>}
                    <button onClick={copy} title="Ctrl+D">
                      Nhân đôi
                    </button>
                    <button onClick={remove}>Xóa</button>
                    <button onClick={() => Z(2)}>Thứ tự lớp</button>
                  </>
                )}
              </div>
            ) : (
              <small>
                Ctrl + kéo để khoanh vùng · Shift + kéo để thêm · Ctrl+G nhóm
              </small>
            )}
          </div>
          <div
            className="ss-space"
            onPointerDown={(e) => start(e, -1, false)}
            onPointerMove={move}
            onPointerUp={(e) => {
              if (marquee.current?.pointer === e.pointerId) {
                drawFrame(e);
                endFrame();
                return;
              }
              const d = drag.current;
              if (d?.pointer !== e.pointerId) return;
              drag.current = null;
              if (!d.changed && d.click) select(d.click);
            }}
            onPointerCancel={() => {
              drag.current = null;
              endFrame(true);
            }}
            onLostPointerCapture={(e) => {
              if (marquee.current?.pointer === e.pointerId) endFrame(true);
            }}
          >
            {frame && <span className="ss-marquee" style={frame} />}
            <div>
              <Surface
                page={page}
                actions={{
                  index: sel,
                  multi: many,
                  pick,
                  blocked,
                  start,
                  edit: (n) => {
                    S(n);
                    Z(1);
                    if (page.items[n].vector || page.items[n].svgCode) return;
                    if (page.items[n].slot || page.items[n].image)
                      requestAnimationFrame(() => upload.current?.click());
                    else requestAnimationFrame(() => editor.current?.select());
                  },
                }}
              />
            </div>
          </div>
          <div className="ss-tools">
            <button disabled={!at} onClick={() => go(at - 1)}>
              ‹
            </button>{" "}
            {at + 1} / {count}{" "}
            <button disabled={at === count - 1} onClick={() => go(at + 1)}>
              ›
            </button>{" "}
            <button title="Thêm đồng hồ đếm ngược nền đen vào trang; chọn nó để chỉnh thời gian và âm thanh" onClick={()=>{
              const found=page.items.findIndex(i=>i.countdown)
              if(found>=0){S(found);Z(1);return}
              const c={name:page.timer?.name||"Lập trình",seconds:(page.timer?.minutes||25)*60,sound:"bell" as const}
              add({x:930,y:20,w:290,h:110,round:true,countdown:c})
            }}>{page.items.some(i=>i.countdown)?'⏱ Sửa đồng hồ':'⏱ Đồng hồ đếm ngược'}</button>
            <button type="button" aria-haspopup="dialog" title={page.notes?"Trang này đã có ghi chú":"Thêm ghi chú cho trang này"} onClick={async()=>{
              const notes=await askEditor({
                title:"Ghi chú giáo viên · Trang "+(at+1),label:"Nội dung ghi chú",
                description:"Chỉ dùng khi soạn bài. Ghi chú không chiếu lên màn hình lớp.",
                initial:page.notes??"",multiline:true,allowEmpty:true,maxLength:4000,
                submitLabel:"Lưu ghi chú",cancelLabel:"Hủy",closeLabel:"Đóng ghi chú",
              });
              if(notes!==null&&notes!==(page.notes??""))update({...page,notes:notes||undefined});
            }}>Ghi chú GV</button>
            <button type="button" className="ss-author-lab" aria-haspopup="dialog" onClick={()=>openLabAuthor(true)}>＋ Lab lập trình 3D</button>
              <button type="button" className="ss-author-lab" aria-haspopup="dialog" onClick={()=>openModelPicker("new")}>＋ Mô hình 3D</button>
              <button type="button" className="ss-author-lab" aria-haspopup="dialog" onClick={()=>openGear(item?.gearDiagram?"edit":"new")}>{item?.gearDiagram?"Sửa sơ đồ bánh răng":"＋ Sơ đồ bánh răng"}</button>
            {page.lab&&<button type="button" className="ss-preview-lab" onClick={previewCurrentLab}>Chạy thử lab</button>}
            {page.lab&&<span className="ss-lab-pair-status" role="status">{labCaption(page)+(labPartner(deck.pages,at)===null?" · Gắn trên slide này":" · Trang ghép "+(labPartner(deck.pages,at)!+1))}</span>}
          </div>
        </div>
        <div className="ss-dock">
          <div className="ss-tabs">
            {["Thành phần", "Thiết kế", "Lớp", "Nghiên cứu"].map((label, j) => (
              <button key={label} aria-pressed={tab === j} onClick={() => Z(j)}>
                <Glyph
                  name={
                    j === 0
                      ? "blocks"
                      : j === 1
                        ? "sliders"
                        : j === 2
                          ? "layers"
                          : "search"
                  }
                />
                {label}
              </button>
            ))}
          </div>
          <div className="ss-pane" hidden={tab !== 0}>
            <Elements
              Surface={Surface}
              selected={item}
              replace={patch}
              insert={(v) => {
                const bundle = v.length > 1 ? uid() : undefined;
                items(
                  [
                    ...page.items,
                    ...v.map((i) => ({ ...i, groups: undefined, bundle })),
                  ],
                  page.items.length + v.length - 1,
                );
              }}
            />
          </div>
          <div className="ss-pane" hidden={tab !== 3}>
            <Research
              active={tab === 3 && !present}
              key={at}
              insert={(v) => items([...list, v], list.length)}
            />
          </div>
          {tab === 2 && (
            <Layers
              list={list}
              pick={pick}
              choose={choose}
              commit={commit}
              edit={() => Z(1)}
            />
          )}
          {tab === 1 && (
            <div className="ss-props">
              {page.items[sel] && !item && (
                <button onClick={() => Z(2)}>
                  Lớp đang khóa hoặc ẩn · Mở bảng lớp
                </button>
              )}
              <strong>
                {chosen ? "Thiết kế đối tượng" : "Thiết kế trang"}
              </strong>
              {chosen && !blocked && (
                <Geometry
                  key={at + "-" + pick.ids.join("-")}
                  list={list}
                  ids={pick.ids}
                  apply={(v) => commit({ list: v, selection: pick })}
                />
              )}
              {sel < 0 && chosen ? (
                <>
                  <strong>
                    {singleGroup ? folder?.name : "Đã chọn"} · {pick.ids.length}{" "}
                    lớp
                  </strong>
                  <small>
                    Nhấp đúp để sửa một thành phần. Kéo góc dưới bên phải để co
                    giãn cả cụm.
                  </small>
                  <button disabled={blocked} onClick={() => edge(true)}>
                    Lên trước
                  </button>
                  <button disabled={blocked} onClick={() => edge(false)}>
                    Ra sau
                  </button>
                </>
              ) : !item ? (
                <>
                  <label>
                    Màu nền
                    <input
                      type="color"
                      value={page.bg}
                      onChange={(e) => update({ ...page, bg: e.target.value })}
                    />
                  </label>
                  <div className="ss-swatches">
                    {[
                      "#ffffff",
                      "#e31f26",
                      "#500cbc",
                      "#ff860d",
                      "#2c2a2b",
                    ].map((bg) => (
                      <button
                        key={bg}
                        style={{ background: bg }}
                        aria-label={bg}
                        onClick={() => update({ ...page, bg })}
                      />
                    ))}
                  </div>
                  <small>
                    Chọn một thành phần để sửa. Kéo để di chuyển hoặc kéo góc
                    dưới bên phải để đổi kích thước.
                  </small>
                </>
              ) : (
                <>
                  {item.text !== undefined && (
                    <>
                      <textarea
                        aria-label="Nội dung"
                        ref={editor}
                        value={item.text}
                        onChange={(e) => patch({ text: e.target.value })}
                      />
                      <label>
                        Cỡ chữ
                        <input
                          type="number"
                          min="1"
                          max="250"
                          value={item.size}
                          onChange={(e) =>
                            patch({ size: clamp(+e.target.value, 250) || 1 })
                          }
                        />
                      </label>
                      <button
                        aria-pressed={!!item.bold}
                        onClick={() => patch({ bold: !item.bold })}
                      >
                        In đậm
                      </button>
                      <div>
                        {["left", "center", "right"].map((a, j) => (
                          <button
                            key={a}
                            aria-pressed={item.align === a}
                            onClick={() => patch({ align: a })}
                          >
                            {["Trái", "Giữa", "Phải"][j]}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  {item.source?.startsWith("https://") && (
                    <a href={item.source} target="_blank" rel="noreferrer">
                      {item.credit} · Xem nguồn ↗
                    </a>
                  )}
                  {item.countdown ? (
                    <>
                      <label>
                        Tên hoạt động
                        <input value={item.countdown.name} onChange={(e) => patch({ countdown: { ...item.countdown!, name: e.target.value } })} />
                      </label>
                      <small>Cùng tên và cùng thời lượng thì giữ thời gian khi chuyển trang.</small>
                      <div className="cd-time">
                        {([["Giờ", 3600, 9], ["Phút", 60, 59], ["Giây", 1, 59]] as const).map(([label, unit, max]) => (
                          <label key={label}>
                            {label}
                            <input type="number" min="0" max={max} value={Math.floor(item.countdown!.seconds / unit) % (unit === 3600 ? 100 : 60)}
                              onChange={(e) => {
                                const c = item.countdown!, cur = Math.floor(c.seconds / unit) % (unit === 3600 ? 100 : 60);
                                const seconds = Math.max(1, Math.min(36000, c.seconds + (clamp(+e.target.value || 0, max) - cur) * unit));
                                patch({ countdown: { ...c, seconds } });
                              }} />
                          </label>
                        ))}
                      </div>
                      <div className="ss-swatches cd-presets">
                        {[1, 5, 10, 15, 25, 60].map((m) => (
                          <button key={m} aria-pressed={item.countdown!.seconds === m * 60} onClick={() => patch({ countdown: { ...item.countdown!, seconds: m * 60 } })}>{m < 60 ? m + "′" : "1 giờ"}</button>
                        ))}
                      </div>
                      <label>
                        Âm thanh khi hết giờ
                        <select value={item.countdown.sound || "bell"} onChange={(e) => patch({ countdown: { ...item.countdown!, sound: e.target.value as "bell" } })}>
                          {SOUNDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </label>
                      <button onClick={() => ring(item.countdown!.sound || "bell", item.countdown!.volume ?? 0.7)}>🔊 Nghe thử</button>
                      <label>
                        Âm thanh khi đang chạy
                        <select value={item.countdown.running || "none"} onChange={(e) => patch({ countdown: { ...item.countdown!, running: e.target.value as "none" } })}>
                          {AMBIENTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </label>
                      <button onClick={() => { const v = item.countdown!.volume ?? 0.7, r = item.countdown!.running || "none"; [12, 11, 10, 3].forEach((s, k) => setTimeout(() => pulse(r, s, v), k * 1000)); }}>🔊 Nghe thử khi chạy</button>
                      <label>
                        Âm lượng {Math.round((item.countdown.volume ?? 0.7) * 100)}%
                        <input type="range" min="0" max="1" step="0.05" value={item.countdown.volume ?? 0.7} onChange={(e) => patch({ countdown: { ...item.countdown!, volume: +e.target.value } })} />
                      </label>
                      <button aria-pressed={item.countdown.label !== false} onClick={() => patch({ countdown: { ...item.countdown!, label: item.countdown!.label === false } })}>Hiện tên hoạt động</button>
                    </>
                  ) : item.svgCode ? (
                    <>
                      <small>
                        Thành phần → Mã SVG → Lấy mã lớp chọn để sửa.
                      </small>
                      <a href={item.image} download="MindX.svg">
                        Tải SVG ↓
                      </a>
                    </>
                  ) : item.vector ? (
                    <>
                      <label>
                        Màu SVG
                        <input
                          type="color"
                          value={item.color}
                          onChange={(e) =>
                            patch({
                              color: e.target.value,
                              image: vectorImage(item.vector!, e.target.value),
                            })
                          }
                        />
                      </label>
                      <div className="ss-swatches">
                        {[
                          "#500cbc",
                          "#e31f26",
                          "#191438",
                          "#ff860d",
                          "#007664",
                          "#ffffff",
                        ].map((color) => (
                          <button
                            key={color}
                            aria-label={color}
                            style={{ background: color }}
                            onClick={() =>
                              patch({
                                color,
                                image: vectorImage(item.vector!, color),
                              })
                            }
                          />
                        ))}
                      </div>
                      <a download={item.vector + ".svg"} href={item.image}>
                        Tải hình SVG ↓
                      </a>
                    </>
                  ) : item.image || item.slot ? (
                    <><button onClick={() => upload.current?.click()}>Chọn ảnh</button>
                    <button type="button" onClick={()=>openModelPicker("replace")}>{item.cad?"Đổi mô hình 3D":"Gắn mô hình 3D"}</button>{item.cad&&<button type="button" onClick={()=>patch({cad:undefined})}>Bỏ 3D, giữ ảnh</button>}</>
                  ) : (
                    <label>
                      Màu
                      <input
                        type="color"
                        value={item.color || item.fill || "#000000"}
                        onChange={(e) =>
                          patch(
                            item.text === undefined
                              ? { fill: e.target.value }
                              : { color: e.target.value },
                          )
                        }
                      />
                    </label>
                  )}
                  <div>
                    <button onClick={() => edge(false)}>Ra sau</button>
                    <button onClick={() => edge(true)}>Lên trước</button>
                  </div>
                  <button onClick={copy}>Nhân đôi đối tượng</button>
                  <button onClick={remove}>Xóa đối tượng</button>
                </>
              )}
              <hr />
              <strong>Trang {at + 1}</strong>
              <div>
                <button disabled={!at} onClick={() => reorder(at, at - 1)}>
                  ↑ Lên
                </button>
                <button
                  disabled={at === count - 1}
                  onClick={() => reorder(at, at + 1)}
                >
                  ↓ Xuống
                </button>
              </div>
              <button onClick={() => insert(page)}>Nhân đôi trang</button>
              <button
                disabled={count === 1}
                onClick={() => {
                  change(
                    deck.pages.filter((_, j) => j !== at),
                    Math.min(at, count - 2),
                  );
                  S(-1);
                }}
              >
                Xóa trang
              </button>
            </div>
          )}
        </div>
      </div>
      {gallery && (
        <div className="ss-overlay" onClick={() => G(false)}>
          <div
            className="ss-gallery"
            role="dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ss-bar">
              <strong>MindX 2026 · Robotics</strong>
              <button onClick={() => insert({ items: [], bg: "#ffffff" })}>
                ＋ Trang trắng
              </button>
              <button onClick={() => G(false)}>Đóng ×</button>
            </div>
            <div>
              {templates.map((p, n) => (
                <button
                  key={n}
                  aria-label={labels[n]}
                  onClick={() => insert(p)}
                >
                  <Surface page={p} />
                  {labels[n]}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {present && (
        <div className="ss-overlay ss-show" onClick={() => showStep(1)}>
          <Surface page={page} play onLaunchLab={()=>setLab(true)} />{!page.items.some(i=>i.countdown)&&<LessonTimer page={page}/>}{lab&&page.lab&&page.items.filter(i=>i.countdown).slice(0,1).map((i,k)=><div key={k} className="cd-float" onClick={e=>e.stopPropagation()}><Countdown item={i} live/></div>)}{page.lab ? lab ? page.lab.challenge===winchLabSlug ? <WinchLab key={at} solution={page.lab.solution} workspaceKey={(location.hash.slice(1)||info.id)+":"+(page.lab.instance??at)+(previewLab?":teacher":":class")} starterXml={page.lab.starterXml} onSaveStarter={previewLab&&!page.lab.solution?(xml)=>{if(page.lab&&page.lab.starterXml!==xml)update({...page,lab:{...page.lab,starterXml:xml}});}:undefined} close={closeActiveLab}/> : isDeliveryLab(page.lab) ? <DeliveryLab key={at} course={page.lab.challenge!.slice(8)} solution={page.lab.solution} workspaceKey={(location.hash.slice(1)||info.id)+":"+(page.lab.instance??at)+(previewLab?":teacher":":class")} starterXml={page.lab.starterXml} onSaveStarter={previewLab&&!page.lab.solution?(xml)=>{if(page.lab&&page.lab.starterXml!==xml)update({...page,lab:{...page.lab,starterXml:xml}});}:undefined} close={closeActiveLab}/> : page.lab.challenge ? <div className="robo-lab" onClick={e=>e.stopPropagation()}><iframe title="RoboCode" src={'/blocky?challenge='+encodeURIComponent(page.lab.challenge)}/><button onClick={closeActiveLab}>Đóng ×</button></div> : <WindLab key={at} id={page.lab.id} solution={page.lab.solution} workspaceKey={(location.hash.slice(1)||info.id)+":"+(page.lab.instance??at)+(previewLab?":teacher":":class")} starterXml={page.lab.starterXml} onSaveStarter={previewLab&&!page.lab.solution?(xml)=>{if(page.lab&&page.lab.starterXml!==xml)update({...page,lab:{...page.lab,starterXml:xml}});}:undefined} close={closeActiveLab}/> : !page.items.some(i=>i.labLaunch&&!hidden(i)&&!locked(i))&&<button className="launchWind" onClick={e=>{e.stopPropagation();setLab(true)}}>{page.lab.challenge&&page.lab.challenge!==winchLabSlug&&!isDeliveryLab(page.lab)?'Mở sân RoboCode 3D':page.lab.solution?'Chạy đáp án 3D':'Lập trình và chạy 3D'}</button> : page.demo&&<Trial key={at}/>}
          <div className="ss-nav ss-teach-dock" onClick={(e) => e.stopPropagation()} role="group" aria-label="Điều khiển trình chiếu">
            <button aria-label="Trang trước" disabled={shownIndex<=0} onClick={() => showStep(-1)}>&lt;</button>{" "}
            <span className="ss-count"><span aria-live="polite">{shownIndex+1} / {visibleInShow.length}</span><progress aria-label="Tiến độ trình chiếu" max={Math.max(1,visibleInShow.length)} value={shownIndex+1}/></span>{" "}
            {visibleInShow.some(index=>deck.pages[index].lab)&&<select aria-label="Nhảy tới nhiệm vụ hoặc đáp án" value={page.lab?String(at):""} disabled={lab} onChange={e=>{
              if(e.target.value!=="")go(Number(e.target.value));
            }}>
              <option value="">Đến phần lập trình</option>
              {visibleInShow.filter(index=>deck.pages[index].lab).map(index=>{
                const ref=deck.pages[index].lab!;
                return <option key={index} value={index}>{ref.solution?"Đáp án":"Nhiệm vụ"} {ref.id}</option>;
              })}
            </select>}
            <button aria-label="Trang tiếp theo" disabled={shownIndex>=visibleInShow.length-1} onClick={() => showStep(1)}>&gt;</button>{" "}
            {deck.pages.some(p=>p.lab?.solution)&&<button type="button" aria-pressed={hideSolutions} disabled={!deck.pages.some(p=>!p.lab?.solution)} onClick={toggleSolutions}>{hideSolutions?"Hiện đáp án":"Ẩn đáp án"}</button>}
            <button onClick={() => {setLab(false);setPreviewLab(false);P(false)}}>Thoát</button>
          </div>
        </div>
      )}
    </div>
  );
}
