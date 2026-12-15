'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import MindxLogo from '../mindx-logo';
import { useFormDialog } from '../components/form-dialog';
import Scorecard from './scorecard';
import { CommandBlocks } from './slides/scratch';
import {
  catalog, courses, stages, lines, concepts, missionId, boardImage,
  loadProgress, saveProgress, emptyProgress, lessonKey, ranking, compareSheets,
  platforms, loadPlatform, savePlatform, platformTools,
  type CourseId, type Progress, type Sheet, type PlatformId,
} from './model';

type Tab = 'learn' | 'practice' | 'score' | 'rules';
const tabs: [Tab, string][] = [['learn', 'Bài học'], ['practice', 'Luyện trên sa bàn'], ['score', 'Chấm điểm'], ['rules', 'Luật thi']];
const isCourse = (v: string | null): v is CourseId => v === 'Basic' || v === 'Advanced' || v === 'Intensive';
const PLAN = [['10’', 'Khởi động', 'Nhắc lại bài trước, nêu nhiệm vụ của buổi.'], ['15’', 'Đọc sân · mẫu', 'Phân tích sa bàn hoặc ví dụ, giáo viên chạy mẫu.'], ['45’', 'Thực hành', 'Viết, chạy thử, sửa chương trình theo nhiệm vụ.'], ['15’', 'Chấm & so sánh', 'Chạy lượt, ghi phiếu, so phương án.'], ['5’', 'Tổng kết', 'Đối chiếu mục tiêu, giao bài tiếp.']] as const;

export default function RoboticsOnline() {
  const [course, setCourse] = useState<CourseId | null>(null);
  const [index, setIndex] = useState(0);
  const [tab, setTab] = useState<Tab>('learn');
  const [progress, setProgress] = useState<Progress>(emptyProgress);
  const [menu, setMenu] = useState(false);
  const [platform, setPlatform] = useState<PlatformId>('vexgo');
  const [picker, setPicker] = useState(false);
  const { ask, dialog } = useFormDialog();

  // Restore progress and the URL state (?course=&lesson=&tab=).
  useEffect(() => {
    setProgress(loadProgress());
    const saved = loadPlatform(); if (saved) setPlatform(saved); else setPicker(true);
    const read = () => {
      const q = new URLSearchParams(location.search), c = q.get('course');
      if (isCourse(c)) {
        setCourse(c);
        const n = Number(q.get('lesson'));
        setIndex(Number.isInteger(n) && n >= 1 && n <= catalog.courses[c].length ? n - 1 : 0);
        const t = q.get('tab'); setTab(tabs.some(([id]) => id === t) ? t as Tab : 'learn');
      } else setCourse(null);
    };
    read(); addEventListener('popstate', read); return () => removeEventListener('popstate', read);
  }, []);

  const go = (c: CourseId | null, i = 0, t: Tab = 'learn') => {
    setCourse(c); setIndex(i); setTab(t); setMenu(false);
    const url = c ? `/online?course=${c}&lesson=${i + 1}${t !== 'learn' ? '&tab=' + t : ''}` : '/online';
    history.pushState(null, '', url); scrollTo({ top: 0 });
    if (c) update(p => ({ ...p, last: { course: c, index: i } }));
  };
  const update = (fn: (p: Progress) => Progress) => setProgress(p => { const n = fn(p); saveProgress(n); return n; });
  const choose = (id: PlatformId) => { setPlatform(id); savePlatform(id); setPicker(false); };
  const plat = platforms.find(p => p.id === platform)!;
  const settings = picker && <PlatformPicker current={loadPlatform()} onPick={choose} onClose={() => { if (!loadPlatform()) choose('vexgo'); else setPicker(false); }} />;
  const countDone = (c: CourseId) => catalog.courses[c].filter((_, i) => progress.done[lessonKey(c, i)]).length;

  const header = <header className="ol-bar">
    <Link href="/" className="ol-brand official-brand" aria-label="Trang chủ mindX"><MindxLogo /><span>ROBOTICS <b>ONLINE</b></span></Link>
    <nav className="ol-nav" aria-label="Khóa học">
      <button onClick={() => go(null)} aria-current={!course ? 'page' : undefined}>Tổng quan</button>
      {courses.map(c => <button key={c.id} onClick={() => go(c.id)} aria-current={course === c.id ? 'page' : undefined}>{c.name}</button>)}
    </nav>
    <div className="ol-bar-tools"><button className="ol-plat-btn" onClick={() => setPicker(true)} aria-haspopup="dialog" title="Đổi nền tảng lập trình"><i style={{ background: plat.color }} aria-hidden="true" />{plat.name}<span aria-hidden="true">⚙</span></button><Link href="/robolab?view=practice">RoboLab</Link><Link href="/classroom">Lớp học</Link></div>
  </header>;

  if (!course) return <main className="ol">{header}<Hub progress={progress} countDone={countDone} go={go} plat={plat} onSettings={() => setPicker(true)} />{dialog}{settings}</main>;

  const list = catalog.courses[course], lesson = list[index], meta = courses.find(c => c.id === course)!;
  const key = lessonKey(course, index), done = !!progress.done[key];
  const goals = lines(lesson.goal), checks = progress.checks[key] || [];
  const board = lesson.field >= 0 ? catalog.boards[lesson.field] : null;
  const path = stages(list);
  const visibleTabs = tabs.filter(([id]) => board || id === 'learn' || id === 'practice');
  const activeTab = visibleTabs.some(([id]) => id === tab) ? tab : 'learn';

  const toggleCheck = (i: number) => update(p => { const c = [...(p.checks[key] || [])]; c[i] = !c[i]; return { ...p, checks: { ...p.checks, [key]: c } }; });
  const complete = () => {
    update(p => ({ ...p, done: { ...p.done, [key]: !done } }));
    if (!done && index < list.length - 1) go(course, index + 1);
  };
  const saveSheet = (s: Sheet) => update(p => ({ ...p, sheets: [...p.sheets, s] }));
  const removeSheet = async (id: string) => {
    const s = progress.sheets.find(x => x.id === id);
    if (await ask({ title: 'Xóa phiếu trận?', description: `Phiếu của “${s?.team}” sẽ bị xóa khỏi bảng xếp hạng trên máy này.`, confirmOnly: true, danger: true, submitLabel: 'Xóa phiếu' }) === null) return;
    update(p => ({ ...p, sheets: p.sheets.filter(x => x.id !== id) }));
  };

  return <main className="ol ol-course" style={{ ['--accent' as string]: meta.accent }}>
    {header}
    <div className="ol-layout">
      <aside className={'ol-path' + (menu ? ' is-open' : '')} aria-label="Lộ trình buổi học">
        <div className="ol-path-head">
          <span className="ol-eyebrow">{meta.level}</span>
          <h2>{meta.name} · {list.length} buổi</h2>
          <Meter value={countDone(course)} total={list.length} />
        </div>
        {path.map(s => <section key={s.title + s.items[0].index}>
          <h3>{s.title}</h3>
          <ol>{s.items.map(({ lesson: l, index: i }) => {
            const d = progress.done[lessonKey(course, i)];
            return <li key={i}><button className={(i === index ? 'is-current ' : '') + (d ? 'is-done' : '')} onClick={() => go(course, i, activeTab)} aria-current={i === index ? 'step' : undefined}>
              <span className="ol-dot" aria-hidden="true">{d ? '✓' : i + 1}</span>
              <span>{l.title}</span>
            </button></li>;
          })}</ol>
        </section>)}
      </aside>

      <article className="ol-lesson">
        <button className="ol-path-toggle" onClick={() => setMenu(m => !m)} aria-expanded={menu}>☰ Lộ trình · Buổi {index + 1}/{list.length}</button>
        <div className="ol-lesson-head">
          <div>
            <p className="ol-eyebrow">Buổi {index + 1} / {list.length} · 90 phút{board ? ` · ${board.name}` : ''}</p>
            <h1>{lesson.title}</h1>
            {concepts(lesson.code).length > 0 && <ul className="ol-tags" aria-label="Kiến thức lập trình">{concepts(lesson.code).map(c => <li key={c}>{c}</li>)}</ul>}
          </div>
          <div className="ol-head-actions">
            {course === 'Basic' && <a className="ol-btn ol-btn-line" href={`/online/present?course=Basic&lesson=${index + 1}`}>▶ Trình chiếu</a>}
            <button className={'ol-btn ' + (done ? 'ol-btn-line' : 'ol-btn-dark')} onClick={complete}>{done ? '✓ Đã hoàn thành' : 'Hoàn thành buổi'}</button>
          </div>
        </div>

        <div className="ol-tabs" role="tablist" aria-label="Phần của buổi học">
          {visibleTabs.map(([id, label]) => <button key={id} role="tab" aria-selected={activeTab === id} onClick={() => go(course, index, id)}>{label}</button>)}
        </div>

        {activeTab === 'learn' && <div className="ol-grid">
          <section className="ol-card">
            <h2>Nội dung</h2>
            <ul className="ol-list">{lines(lesson.content).map(t => <li key={t}>{t}</li>)}</ul>
            <h2>Tiến trình gợi ý</h2>
            <ol className="ol-plan">{PLAN.map(([m, t, d]) => <li key={t}><b>{m}</b><span><strong>{t}</strong>{d}</span></li>)}</ol>
          </section>
          <section className="ol-card">
            <h2>Mục tiêu cần đạt</h2>
            <p className="ol-muted">Đánh dấu khi đã có minh chứng.</p>
            <ul className="ol-goals">{goals.map((g, i) => <li key={g}><label><input type="checkbox" checked={!!checks[i]} onChange={() => toggleCheck(i)} /><span>{g}</span></label></li>)}</ul>
            <Meter value={goals.filter((_, i) => checks[i]).length} total={goals.length} label="mục tiêu" />
            {lesson.evidence && <p className="ol-evidence"><b>Minh chứng nộp</b>{lesson.evidence}</p>}
            {board && <figure className="ol-thumb" onClick={() => go(course, index, 'practice')}>
              <img src={boardImage(lesson.field)} alt={`Sa bàn ${board.name}`} width={1400} height={677} />
              <figcaption>Sa bàn {board.name} · 2362 × 1143 mm</figcaption>
            </figure>}
          </section>
          <section className="ol-card ol-span">
            <div className="ol-card-head"><h2>Câu lệnh trên {plat.name}</h2><button className="ol-link" onClick={() => setPicker(true)}>Đổi nền tảng</button></div>
            <p className="ol-muted">{plat.editor} và {plat.python}. Các khái niệm của buổi được tô đậm.</p>
            <table className="ol-table ol-cmd"><thead><tr><th>Khái niệm</th><th>Khối lệnh</th><th>Python</th></tr></thead><tbody>
              {plat.commands.map(c => { const hit = concepts(lesson.code).some(k => match(k, c.concept)); return <tr key={c.concept} className={hit ? 'is-hit' : ''}><th>{c.concept}</th><td><CommandBlocks concept={c.concept} platform={plat.id} /></td><td><code>{c.python}</code></td></tr>; })}
            </tbody></table>
          </section>
        </div>}

        {activeTab === 'practice' && (board ? <div className="ol-practice">
          <figure className="ol-mat"><img src={boardImage(lesson.field)} alt={`Sa bàn ${board.name}`} width={1400} height={677} /></figure>
          <div className="ol-launch">
            <a className="ol-launch-card is-primary" href={`/robolab?mission=${missionId(lesson.field)}`}>
              <span className="ol-eyebrow">Khuyến nghị</span><strong>Sân 3D có vật lý</strong>
              <p>Robot {plat.name} ({plat.robot}). Lập trình khối hoặc Python, đồng hồ 2:00 tự dừng robot.</p><b>Mở RoboLab →</b>
            </a>
            <a className="ol-launch-card" href={`/training?syllabus=${lesson.field}`}>
              <span className="ol-eyebrow">Nhanh, nhẹ</span><strong>Sân 2D</strong>
              <p>Thử tuyến chạy và đẩy vật trên mặt phẳng, hợp với máy cấu hình thấp.</p><b>Mở sân 2D →</b>
            </a>
            <button className="ol-launch-card" onClick={() => go(course, index, 'score')}>
              <span className="ol-eyebrow">Sau khi chạy</span><strong>Chấm 3 lượt</strong>
              <p>Ghi điểm từng nhiệm vụ theo trạng thái sân lúc hết giờ và lưu vào bảng xếp hạng.</p><b>Mở phiếu chấm →</b>
            </button>
          </div>
        </div> : <div className="ol-launch ol-launch-row">
          {(lesson.practice?.length ? [...lesson.practice.map(x => ({ ...x, hint: x.href.startsWith('/robolab') ? 'Sân luyện 3D của buổi này' : 'Công cụ luyện của buổi này' })), ...platformTools(platform, lesson.title).slice(0, 1)] : platformTools(platform, lesson.title)).map(p => <a key={p.href + p.label} className="ol-launch-card" href={p.href}><strong>{p.label}</strong><p>{p.hint}</p><b>Mở →</b></a>)}
        </div>)}

        {activeTab === 'score' && board && <Scorecard key={lesson.field} board={board} field={lesson.field} sheets={progress.sheets} onSave={saveSheet} onRemove={removeSheet} />}

        {activeTab === 'rules' && board && <div className="ol-grid">
          <section className="ol-card">
            <h2>Cách chạy một lượt</h2>
            <ul className="ol-list">
              <li>Mỗi đội thi <b>3 lượt</b>, mỗi lượt <b>2 phút</b>. Robot tự hành hoàn toàn, không điều khiển từ xa.</li>
              <li>Robot bắt đầu với hình chiếu nằm hoàn toàn trong <b>Bến xuất phát</b>, khởi động theo hiệu lệnh trọng tài.</li>
              <li>Lượt kết thúc khi hết giờ, khi đội báo dừng hoặc khi robot rơi khỏi sa bàn. Điểm tính theo trạng thái sân ngay lúc kết thúc.</li>
              <li><b>Xếp hạng</b> theo lượt cao nhất; bằng điểm thì so lượt cao nhì, rồi thời gian của lượt cao nhất.</li>
            </ul>
            <a className="ol-link" href={board.url} target="_blank" rel="noreferrer">Mở luật gốc của đề ↗</a>
          </section>
          <section className="ol-card">
            <h2>Bảng điểm · tối đa {board.groups.reduce((s, g) => s + g.max, 0)}</h2>
            <table className="ol-table"><tbody>{board.groups.map(g => <tr key={g.label}><th>{g.label}</th><td>{g.detail}</td><td className="ol-num">{g.max}</td></tr>)}</tbody></table>
          </section>
        </div>}

        <nav className="ol-pager" aria-label="Chuyển buổi">
          <button className="ol-btn ol-btn-line" disabled={index === 0} onClick={() => go(course, index - 1)}>← Buổi {index}</button>
          <button className="ol-btn ol-btn-line" disabled={index === list.length - 1} onClick={() => go(course, index + 1)}>Buổi {index + 2} →</button>
        </nav>
      </article>
    </div>
    {dialog}{settings}
  </main>;
}

/** Loose match between a syllabus concept ("If/Else; cảm biến màu") and a command row. */
function match(concept: string, row: string) {
  const c = concept.toLowerCase(), r = row.toLowerCase();
  if (/if|điều kiện|quyết định/.test(c)) return r.startsWith('điều kiện');
  if (/lặp|loop|repeat/.test(c)) return r.startsWith('vòng lặp');
  if (/khoảng cách/.test(c)) return r.startsWith('khoảng cách');
  if (/màu|cảm biến/.test(c)) return r.startsWith('cảm biến');
  if (/giờ|thời gian|timeout|đếm/.test(c)) return r.startsWith('đợi');
  if (/di chuyển|căn hướng|hướng|chặng/.test(c)) return r.startsWith('đi thẳng') || r.startsWith('rẽ');
  if (/lấy|gắp|giao/.test(c)) return r.startsWith('gắp');
  return false;
}

function PlatformPicker({ current, onPick, onClose }: { current: PlatformId | null; onPick: (id: PlatformId) => void; onClose: () => void }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  return <div className="ol-modal" role="presentation" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="ol-modal-box" role="dialog" aria-modal="true" aria-labelledby="plat-title">
      <p className="ol-eyebrow">Cài đặt</p>
      <h2 id="plat-title">Bạn lập trình trên nền tảng nào?</h2>
      <p className="ol-muted">Nền tảng quyết định robot trên sân 3D, công cụ luyện và bảng câu lệnh trong mỗi buổi. Đổi lại bất cứ lúc nào bằng nút trên thanh đầu trang.</p>
      <div className="ol-plat-grid">
        {platforms.map((p, i) => <button key={p.id} autoFocus={i === 0} className={'ol-plat' + (current === p.id ? ' is-on' : '')} aria-pressed={current === p.id} onClick={() => onPick(p.id)} style={{ ['--plat' as string]: p.color }}>
          <span className="ol-plat-swatch" aria-hidden="true" />
          <strong>{p.name}</strong><small>{p.kit}</small>
          <span className="ol-plat-meta">{p.editor}<br />{p.python}</span>
        </button>)}
      </div>
      {current && <button className="ol-btn ol-btn-line" onClick={onClose}>Đóng</button>}
    </div>
  </div>;
}

function Meter({ value, total, label = 'buổi' }: { value: number; total: number; label?: string }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return <div className="ol-meter"><div role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={total} aria-label={`${value}/${total} ${label}`}><i style={{ width: pct + '%' }} /></div><span>{value}/{total} {label}</span></div>;
}

function Hub({ progress, countDone, go, plat, onSettings }: { progress: Progress; countDone: (c: CourseId) => number; go: (c: CourseId | null, i?: number, t?: Tab) => void; plat: (typeof platforms)[number]; onSettings: () => void }) {
  const last = progress.last;
  const bests = useMemo(() => catalog.boards.map((b, f) => {
    const list = progress.sheets.filter(s => s.field === f).sort((x, y) => compareSheets(b, x, y));
    return list[0] ? { team: list[0].team, best: ranking(b, list[0]).best } : null;
  }), [progress.sheets]);
  const boardLesson = (f: number): [CourseId, number] => { const c: CourseId = f < 3 ? 'Advanced' : 'Intensive'; return [c, catalog.courses[c].findIndex(l => l.field === f)]; };
  return <>
    <section className="ol-hero">
      <div>
        <p className="ol-eyebrow"><span className="ol-live" />Lớp học trực tuyến · không cần bộ kit</p>
        <h1>Học robotics online<br /><em>từ khối lệnh đầu tiên</em> đến trận chung kết.</h1>
        <p className="ol-lead">Ba cấp độ, 42 buổi học theo syllabus mindX. Mỗi buổi có nội dung, mục tiêu, sân ảo để luyện và phiếu chấm đúng luật thi.</p>
        <button className="ol-plat-line" onClick={onSettings}><i style={{ background: plat.color }} aria-hidden="true" />Đang học với <b>{plat.name}</b> · {plat.editor} / {plat.python}<span>Đổi</span></button>
        <div className="ol-hero-actions">
          {last ? <button className="ol-btn ol-btn-dark ol-big" onClick={() => go(last.course, last.index)}>Học tiếp · {last.course} buổi {last.index + 1} →</button>
            : <button className="ol-btn ol-btn-dark ol-big" onClick={() => go('Basic')}>Bắt đầu với Basic →</button>}
          <button className="ol-btn ol-btn-line ol-big" onClick={() => go('Advanced', 0, 'practice')}>Thử sân thi đấu</button>
        </div>
      </div>
      <ol className="ol-flow" aria-label="Một buổi học">
        {[['01', 'Học', 'Nội dung và mục tiêu của buổi'], ['02', 'Luyện', 'Lập trình robot trên sa bàn 3D'], ['03', 'Chấm', '3 lượt × 2 phút theo luật'], ['04', 'Xếp hạng', 'Lượt cao nhất, hòa thì so thời gian']].map(([n, t, d]) => <li key={n}><b>{n}</b><strong>{t}</strong><span>{d}</span></li>)}
      </ol>
    </section>

    <section className="ol-section" aria-labelledby="courses">
      <h2 id="courses" className="ol-h2">Lộ trình khóa học</h2>
      <div className="ol-courses">
        {courses.map(c => { const n = catalog.courses[c.id].length, d = countDone(c.id), fields = [...new Set(catalog.courses[c.id].map(l => l.field).filter(f => f >= 0))];
          return <article key={c.id} className="ol-course-card" style={{ ['--accent' as string]: c.accent }}>
            <div className="ol-course-top"><span className="ol-pill">{c.level}</span><span className="ol-muted">{n} buổi × 90’</span></div>
            <h3>{c.name}</h3><p className="ol-course-aud">{c.audience}</p>
            <p>{c.summary}</p>
            {fields.length > 0 ? <div className="ol-minis">{fields.map(f => <img key={f} src={boardImage(f)} alt={catalog.boards[f].name} title={catalog.boards[f].name} width={140} height={68} loading="lazy" />)}</div>
              : <ul className="ol-mini-tags">{['Chuyển động', 'Vòng lặp', 'Cảm biến', 'Mê cung'].map(t => <li key={t}>{t}</li>)}</ul>}
            <Meter value={d} total={n} />
            <button className="ol-btn ol-btn-dark ol-wide" onClick={() => go(c.id, Math.min(d, n - 1))}>{d === 0 ? 'Vào khóa học' : d === n ? 'Ôn lại khóa học' : 'Học tiếp buổi ' + (Math.min(d, n - 1) + 1)}</button>
          </article>; })}
      </div>
    </section>

    <section className="ol-section" aria-labelledby="boards">
      <h2 id="boards" className="ol-h2">Sáu sa bàn thi đấu</h2>
      <p className="ol-muted ol-sub">Kích thước 2362 × 1143 mm như thảm WRO. Bấm để luyện ngay trên sân 3D hoặc mở bài học đầu tiên của sa bàn.</p>
      <div className="ol-boards">
        {catalog.boards.map((b, f) => { const [c, i] = boardLesson(f), best = bests[f];
          return <article key={b.name} className="ol-board-card">
            <button className="ol-board-img" onClick={() => go(c, i, 'practice')} aria-label={`Luyện sa bàn ${b.name}`}><img src={boardImage(f)} alt="" width={1400} height={677} loading="lazy" /></button>
            <div className="ol-board-body">
              <span className="ol-pill">{f < 3 ? 'Tiểu học · Advanced' : 'THCS · Intensive'}</span>
              <h3>{b.name}</h3>
              <p className="ol-muted">{b.groups.filter(g => !g.label.startsWith('Về bến') && !g.label.startsWith('Thưởng')).map(g => g.label).join(' · ')}</p>
              <div className="ol-board-foot">
                <span>{best ? <>Cao nhất <b>{best.best}</b>/200 · {best.team}</> : 'Chưa có lượt chấm'}</span>
                <a href={`/robolab?mission=${missionId(f)}`} className="ol-link">Sân 3D →</a>
              </div>
            </div>
          </article>; })}
      </div>
    </section>
    <footer className="ol-foot"><span>mindX Robotics Online · tiến độ lưu trên trình duyệt này</span><Link href="/">Về trang chủ</Link></footer>
  </>;
}
