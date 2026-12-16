"use client";
import { useEffect, useState } from "react";
import { get, set, delMany } from "idb-keyval";
import {
  list,
  save,
  newInfo,
  catalog,
  bodyKey,
  uid,
  type Info,
  type Folder,
} from "./storage";
import type { Deck, Page } from "./deck";
import {Materials,importLesson,type ClassFolder} from "./materials"
import Shared, {type Collaboration} from "./shared"
import {CloudDraft,CloudDraftList,DraftAccount,copyToCloud,useDraftAccount} from "./private-drafts";
import templates from "./templates.json";
import {isPublicLesson,legacyLessonEnabled,legacyLessonSlug} from "./studio-auth";
import {lessonSearchKey} from "./lesson-search";
import "./home.css";

export default function Home({
  Surface,
  starter,
  Studio,
}: {
  Surface: React.ComponentType<{ page: Page; play?:boolean }>;
  starter: Deck;
  Studio: React.ComponentType<{ info: Info; initial: Deck; shared?:Collaboration }>;
}) {
  const draftAccount=useDraftAccount(!legacyLessonEnabled);
  const [legacyLesson,setLegacyLesson]=useState(false);
  useEffect(()=>{
    const check=()=>setLegacyLesson(legacyLessonEnabled&&location.hash.startsWith("#shared=")&&isPublicLesson(location.hash.slice(8)));
    check();window.addEventListener("hashchange",check);
    return ()=>window.removeEventListener("hashchange",check);
  },[]);
  const [rows, L] = useState<Info[]>([]),
    [folders, F] = useState<ClassFolder[]>([]),
    [dir, A] = useState(""),
    [q, Q] = useState(""),
    [stars, H] = useState(false),
    [sort, O] = useState(false);
  const [open, E] = useState<{ initial: Deck; info: Info } | null>(null),
    [loading, B] = useState(true),
    [err, X] = useState("");
  const [modal, M] = useState<{
    label: string;
    run: (s: string) => Promise<void>;
    value: string;
  } | null>(null);
  async function reload() {
    const data = await list();
    L(data);
    F((await get<Folder[]>("folders", catalog())) || []);
    return data;
  }
  useEffect(() => {
    if(!legacyLessonEnabled&&!draftAccount.signed){E(null);L([]);F([]);return;}
    let n = 0;
    async function route() {
      const seq = ++n;
      B(true);
      X("");
      E(null);
      try {
        let id = location.hash.slice(1);
        if(id.startsWith("shared=")||id.startsWith("draft="))id=""
        if(id.startsWith('lesson=')){
          id=await (await import('./cloud')).openLesson(id.slice(7))
          if(seq!==n)return
        }
        const data = await list();
        const info = data.find((r) => r.id === id);
        const initial = info && (await get<Deck>(bodyKey(info.id)));
        const dirs = await get<Folder[]>("folders", catalog());
        if (seq !== n) return;
        F(dirs || []);
        L(data);
        if (info && initial) {
          E({ info, initial });
          A(info.folder);
        } else if (id) X("Không tìm thấy bài trong trình duyệt này.");
      } catch {
        if(seq===n) X(location.hash.startsWith("#lesson=")?"Chưa mở được bài. Kiểm tra mạng và liên kết rồi tải lại trang.":"Không đọc được dữ liệu trên máy.");
      } finally {
        if (seq === n) B(false);
      }
    }
    route();
    window.addEventListener("hashchange", route);
    return () => {
      n++;
      window.removeEventListener("hashchange", route);
    };
  }, [draftAccount.signed]);
  function ask(
    label: string,
    value: string,
    run: (s: string) => Promise<void>,
  ) {
    M({ label, value, run });
  }
  async function foldersSave(next: ClassFolder[]) {
    await set("folders", next, catalog());
    F(next);
  }
  function create(kind: number) {
    ask(
      "Tên bài trình chiếu",
      kind === 1 ? starter.title : "",
      async (title) => {
        const info = newInfo(dir);
        const draft:Deck={
          title,
          pages:
            kind === 1
              ? starter.pages
              : kind === 2
                ? templates.slice(0, 21)
                : [{ bg: "#ffffff", items: [] }],
        };
        if(draftAccount.signed){
          location.hash="draft="+await copyToCloud(draft);
        }else{
          await save(info,draft);
          location.hash=info.id;
        }
      },
    );
  }
  async function change(i: Info, patch: Partial<Info>) {
    await set("slide-info:" + i.id, { ...i, ...patch });
    await reload();
  }
  function select(id: string) {
    A(id);
    Q("");
    H(false);
  }
  const current = folders.find((f) => f.id === dir);
  const view = rows
    .filter(
      (i) =>
        (!dir || i.folder === dir) &&
        (!stars || i.favorite) &&
        lessonSearchKey(i.name).includes(lessonSearchKey(q)),
    )
    .sort((a, b) =>
      sort ? a.name.localeCompare(b.name, "vi") : b.updated - a.updated,
    );
  if(!legacyLessonEnabled&&!draftAccount.ready)return <div className="sh">Đang kiểm tra đăng nhập.</div>;
  if(!draftAccount.signed&&legacyLesson)return <Shared Studio={Studio} legacyRead/>;
  if(!legacyLessonEnabled&&!draftAccount.signed)return <main className="sh sh-login">
    <div className="sh-login-brand"><small className="sh-login-kicker">MindX Robotics</small><h1>Slide Studio</h1><p>Soạn giáo trình, chuẩn bị mô hình 3D và trình chiếu từ cùng một nơi.</p></div>
    <section className="sh-login-panel" aria-labelledby="studio-signin"><h2 id="studio-signin">Đăng nhập</h2><p>Mở kho bài trình chiếu của bạn.</p><DraftAccount account={draftAccount}/>{legacyLessonEnabled&&<p><a href={"#shared="+legacyLessonSlug}>Xem SEMIB 01 (bài công khai)</a></p>}</section>
  </main>;
  if (loading) return <div className="sh">Đang mở thư viện…</div>;
  if (location.hash.startsWith("#shared=")) return <Shared Studio={Studio}/>;
  if(location.hash.startsWith("#draft=")){
    if(legacyLessonEnabled)return <main className="sh"><p>Kho tài khoản không bật trên bản này. <a href="#">Về Bài trình chiếu</a></p></main>;
    const id=location.hash.slice(7);return <main className="sh"><CloudDraft key={id} id={id} signed={draftAccount.signed} Studio={Studio}/></main>;
  }
  if (open) return <Studio key={open.info.id} {...open} />;
  return (
    <div className="sh sh-library">
      <div className="sh-hero">
        <div>
          <small>MINDX ROBOTICS / KHÔNG GIAN SOẠN BÀI</small>
          <h1>Slide Studio</h1>
          <p>Soạn bài, quản lý bản nháp và mở mô phỏng Robotics khi trình chiếu.</p>
        </div>
        <button
          onClick={() =>
            ask("Tạo thư mục", "", async (name) => {
              const id = uid();
              await foldersSave([...folders, { name, id }]);
              select(id);
            })
          }
        >
          ＋ Thư mục
        </button>
        <button onClick={()=>document.getElementById("lesson-package")?.click()}>Nhập gói bài</button><input type="file" id="lesson-package" hidden accept=".mindx,.zip" onChange={async e=>{const file=e.target.files?.[0];e.target.value="";if(file)try{const localId=await importLesson(file);if(!draftAccount.signed){location.hash=localId;return;}const local=await get<Deck>(bodyKey(localId));if(!local)throw Error();try{location.hash="draft="+await copyToCloud(local);}catch{X("Đã nhập bài xuống máy, nhưng chưa đồng bộ được lên kho.");void reload();}}catch{X("Không đọc được gói bài MindX.")}}}/>
        <button onClick={() => create(0)}>＋ Tạo slide</button>
      </div>
      <div className="sh-session">{legacyLessonEnabled?<small className="sh-meta">Không cần đăng nhập. Bài cá nhân lưu trong trình duyệt này. Bài dùng chung tự lưu và đồng bộ cho mọi người.</small>:<><small className="sh-meta">Bản nháp trên kho tự lưu theo tài khoản.</small><DraftAccount account={draftAccount}/></>}</div>
      {err && <p className="sh-alert" role="alert">{err}</p>}
      <div className="sh-section-heading"><h2>Bắt đầu nhanh</h2><small>Chọn bố cục có sẵn để giữ màu và khung MindX.</small></div>
      <div className="sh-quick">
        {[
          ["Trang trắng", "Bắt đầu với khung 16:9"],
          ["Bài mẫu Robotics", "7 trang · Cảm biến và robot dò line"],
          ["Trọn bộ MindX", "21 bố cục có thể chỉnh sửa"],
        ].map(([name, note], j) => (
          <button key={name} onClick={() => create(j)}>
            <div>
              {j ? <Surface page={templates[j === 1 ? 0 : 2]} /> : "＋"}
            </div>
            <span>
              {name}
              <small>{note}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="sh-folder-bar"><h2>Thư mục trên máy</h2>
      <div className="sh-dirs">
        {[{ id: "", name: "Tất cả bài" }, ...folders].map((f) => (
          <button
            key={f.id}
            aria-pressed={dir === f.id}
            onClick={() => select(f.id)}
          >
            <svg width="21" height="20" viewBox="0 0 24 20" fill="currentColor">
              <path d="M1 4Q1 1 4 1H9L12 4H21Q23 4 23 6V17Q23 19 21 19H3Q1 19 1 17Z" />
            </svg>
            {f.name}{" "}
            <small>
              {rows.filter((i) => !f.id || i.folder === f.id).length}
            </small>
          </button>
        ))}
      </div>
      </div>
      <div className="sh-row sh-catalog-toolbar">
        <h2>{current?.name || "Bài trình chiếu"}</h2>
        {current && (
          <>
            <button
              onClick={() =>
                ask("Đổi tên thư mục", current.name, async (name) =>
                  foldersSave(
                    folders.map((f) => (f.id === dir ? { ...f, name } : f)),
                  ),
                )
              }
            >
              Đổi tên
            </button>
            {!current.files?.length&&!rows.some((i) => i.folder === dir) && (
              <button
                onClick={async () => {
                  await foldersSave(folders.filter((f) => f.id !== dir));
                  select("");
                }}
              >
                Xóa thư mục trống
              </button>
            )}
          </>
        )}
        <input
          placeholder="Tìm bài trình chiếu…"
          aria-label="Tìm bài trình chiếu"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        <button aria-pressed={stars} onClick={() => H(!stars)}>
          ★ Yêu thích
        </button>
        <button onClick={() => O(!sort)}>
          {sort ? "Tên A–Z" : "Mới nhất"} ↓
        </button>
      </div>
      {!current&&!stars&&<>
        <CloudDraftList signed={draftAccount.signed} query={q} sort={sort}/>
        <Shared Studio={Studio} query={q} sort={sort} legacyRead={legacyLessonEnabled}/>
      </>}
      <div className="sh-section-heading"><h2>{current?"Bài trong thư mục":"Bài lưu trên máy"}</h2><small>{view.length} bài</small></div>
      {!view.length && (
        <div className="sh-empty">
          {q || stars
            ? "Không có bài phù hợp."
            : "Chưa có bài lưu riêng trên máy. Bản đồng bộ nằm ở Kho riêng."}
        </div>
      )}
      {current&&<Materials key={dir} folder={current} update={f=>foldersSave(folders.map(v=>v.id===dir?f:v))}/>}
      <div className="sh-cards">
        {view.map((i) => (
          <div key={i.id}>
            <button
              className="sh-cover"
              onClick={() => (location.hash = i.id)}
              aria-label={"Mở " + i.name}
            >
              <Surface page={i.cover} />
              <b>{i.name}</b>
            </button>
            <div className="sh-row">
              <small>
                {i.count} trang ·{" "}
                {new Date(i.updated).toLocaleDateString("vi-VN")}
              </small>
              <button
                aria-label="Yêu thích"
                aria-pressed={i.favorite}
                onClick={() => change(i, { favorite: !i.favorite })}
              >
                {i.favorite ? "★" : "☆"}
              </button>
              <details>
                <summary>Quản lý</summary>
                <div>
                  <select
                    aria-label="Chuyển đến thư mục"
                    value={i.folder}
                    onChange={(e) => change(i, { folder: e.target.value })}
                  >
                    <option value="">Ngoài thư mục</option>
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                  {draftAccount.signed&&<button type="button" onClick={async e=>{
                    const button=e.currentTarget;button.disabled=true;X("");
                    try{const local=await get<Deck>(bodyKey(i.id));if(!local)throw Error("Không tìm thấy bài trên máy.");location.hash="draft="+await copyToCloud(local);}
                    catch(error){X(error instanceof Error?error.message:"Chưa sao chép được bài.");}
                    finally{button.disabled=false;}
                  }}>Sao chép vào kho riêng</button>}
                  {["Đổi tên", "Tạo bản sao"].map((action, j) => (
                    <button
                      key={action}
                      onClick={() =>
                        ask(
                          action,
                          i.name + (j ? " (bản sao)" : ""),
                          async (title) => {
                            const d = await get<Deck>(bodyKey(i.id));
                            if (!d) throw Error();
                            await save(j ? newInfo(i.folder) : i, {
                              ...d,
                              title,
                            });
                            await reload();
                          },
                        )
                      }
                    >
                      {action}
                    </button>
                  ))}
                  <button
                    onClick={async () => {
                      if (confirm("Xóa vĩnh viễn bài " + i.name + "?")) {
                        await delMany([bodyKey(i.id), "slide-info:" + i.id]);
                        await reload();
                      }
                    }}
                  >
                    Xóa bài
                  </button>
                </div>
              </details>
            </div>
          </div>
        ))}
      </div>
      {modal && (
        <div className="ss-overlay">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const title = modal.value.trim();
              if (!title) return;
              try {
                await modal.run(title);
                M(null);
              } catch {
                alert("Không lưu được. Kiểm tra dung lượng trình duyệt.");
              }
            }}
          >
            <h2>{modal.label}</h2>
            <input
              required
              autoFocus
              maxLength={140}
              placeholder={modal.label}
              value={modal.value}
              onChange={(e) => M({ ...modal, value: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Escape") M(null);
              }}
            />
            <button type="button" onClick={() => M(null)}>
              Hủy
            </button>{" "}
            <button type="submit">Xác nhận</button>
          </form>
        </div>
      )}
    </div>
  );
}
