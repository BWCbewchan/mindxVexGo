'use client';
// Teacher view of one online class: live board, progress grid, invite (code / link / QR) and settings.
import { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { courses, platforms, type CourseId, type PlatformId } from '../online/model';
import type { Room } from './model';
import {
  ONLINE_MS, ago, clearHelp, deleteClass, errorText, formatCode, joinLink, lessonTitle, lessonsOf, loadClass, platformName, removeStudent, reviewWork, updateClass,
  type CloudClass, type CloudStudent, type CloudWork,
} from './online-api';

const TONES = ['#4c97ff', '#ff8c1a', '#59c059', '#9966ff', '#ff6680', '#5cb1d6', '#e6ac00', '#2e9f86'];
export const tone = (name: string) => TONES[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % TONES.length];
export const initials = (name: string) => name.trim().split(/\s+/).slice(-2).map(w => w[0]).join('').toUpperCase();
const qrOf = (text: string, width = 480) => QRCode.toDataURL(text, { margin: 1, width, errorCorrectionLevel: 'M', color: { dark: '#173b34', light: '#ffffff' } });
function useQr(text: string) {
  const [src, setSrc] = useState('');
  useEffect(() => { let live = true; if (text) void qrOf(text).then(u => { if (live) setSrc(u); }); return () => { live = false; }; }, [text]);
  return src;
}
function useNow(ms = 1000) { const [now, setNow] = useState(() => Date.now()); useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]); return now; }
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

type Seat = { name: string; student?: CloudStudent; work?: CloudWork; state: 'away' | 'help' | 'done' | 'draft' | 'working' | 'idle' };
type Tab = 'live' | 'progress' | 'settings';

export function LiveClass({ room, notify, onRename, onUnlink }: { room: Room; notify: (t: string) => void; onRename: (name: string) => void; onUnlink: () => void }) {
  const id = room.cloud!.id;
  const [cls, setCls] = useState<CloudClass | null>(null), [students, setStudents] = useState<CloudStudent[]>([]), [work, setWork] = useState<CloudWork[]>([]);
  const [error, setError] = useState(''), [loaded, setLoaded] = useState(false), [tab, setTab] = useState<Tab>('live'), [invite, setInvite] = useState(false);
  const [open, setOpen] = useState<{ name: string; studentId?: string; lesson: number } | null>(null);
  const now = useNow();

  const refresh = useCallback(async () => {
    try {
      const r = await loadClass(id);
      setLoaded(true);
      if (!r.cls) { setError('Không tìm thấy lớp online này trên máy chủ (đã xoá, hoặc thuộc tài khoản khác).'); setCls(null); return; }
      setCls(r.cls); setStudents(r.students); setWork(r.work); setError('');
    } catch (e) { setLoaded(true); setError(errorText(e)); }
  }, [id]);
  useEffect(() => { void refresh(); const t = setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, 5000); return () => clearInterval(t); }, [refresh]);

  async function patch(p: Partial<CloudClass>) {
    if (!cls) return; const before = cls; setCls({ ...cls, ...p });
    try { await updateClass(cls.id, p); } catch (e) { setCls(before); setError(errorText(e)); }
  }

  const seats = useMemo<Seat[]>(() => {
    if (!cls) return [];
    const byName = new Map(students.map(s => [s.name.toLowerCase(), s]));
    const names = [...new Set([...cls.roster, ...students.map(s => s.name)].map(n => n.trim()))].filter(Boolean);
    const seen = new Set<string>();
    return names.filter(n => { const k = n.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).map(name => {
      const student = byName.get(name.toLowerCase()), w = student && work.find(x => x.student_id === student.id && x.lesson === cls.lesson);
      const online = !!student && now - Date.parse(student.seen_at) < ONLINE_MS;
      const state: Seat['state'] = !student ? 'away' : student.help_at ? 'help' : w?.submitted ? 'done' : w ? 'draft' : online ? 'working' : 'idle';
      return { name, student, work: w, state };
    }).sort((a, b) => order(a.state) - order(b.state) || a.name.localeCompare(b.name, 'vi'));
  }, [cls, students, work, now]);

  if (!loaded) return <div className="ch-panel"><p className="ch-muted">Đang mở lớp…</p></div>;
  if (!cls) return <div className="ch-panel ch-alert"><p>{error}</p><div className="ch-row"><button className="ch-btn" onClick={() => void refresh()}>Thử lại</button><button className="ch-btn-ghost" onClick={onUnlink}>Gỡ liên kết lớp online</button></div></div>;

  const joined = students.length, online = seats.filter(s => s.student && now - Date.parse(s.student.seen_at) < ONLINE_MS).length;
  const done = seats.filter(s => s.state === 'done').length, help = seats.filter(s => s.state === 'help');
  const left = cls.timer_end ? Math.max(0, Math.round((Date.parse(cls.timer_end) - now) / 1000)) : 0;
  const lessons = lessonsOf(cls.course);

  return <>
    <section className="ch-classhead">
      <div className="ch-classhead-main">
        <p className="ch-kicker">{platformName(cls.platform)} · {courses.find(c => c.id === cls.course)?.name}</p>
        <h1>{cls.name}</h1>
        <p className="ch-muted">Buổi {cls.lesson}: {lessonTitle(cls.course, cls.lesson)}</p>
      </div>
      <button className="ch-codechip" onClick={() => setInvite(true)} title="Mời học viên vào lớp">
        <span>Mã lớp</span><strong>{formatCode(cls.code)}</strong><em>Mời vào lớp · QR</em>
      </button>
    </section>

    {error && <p className="ch-alert" role="alert">{error}</p>}

    <nav className="ch-tabs" role="tablist" aria-label="Phần của lớp">
      {([['live', 'Trực tiếp'], ['progress', 'Tiến độ & bài nộp'], ['settings', 'Cài đặt lớp']] as [Tab, string][]).map(([k, label]) =>
        <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}{k === 'live' && help.length > 0 && <b className="ch-badge">{help.length}</b>}</button>)}
    </nav>

    {tab === 'live' && <>
      <div className="ch-stats">
        <Stat label="Đã vào lớp" value={`${joined}/${Math.max(seats.length, joined)}`} />
        <Stat label="Đang online" value={online} tone="#2e9f86" />
        <Stat label={`Đã nộp buổi ${cls.lesson}`} value={done} tone="#4c97ff" />
        <Stat label="Cần giúp" value={help.length} tone={help.length ? '#d9534f' : undefined} />
      </div>

      <div className="ch-live">
        <aside className="ch-controls">
          <section className="ch-panel">
            <h3>Buổi đang dạy</h3>
            <div className="ch-stepper">
              <button aria-label="Buổi trước" disabled={cls.lesson <= 1} onClick={() => void patch({ lesson: cls.lesson - 1 })}>‹</button>
              <select value={cls.lesson} onChange={e => void patch({ lesson: Number(e.target.value) })} aria-label="Chọn buổi">{lessons.map((l, i) => <option key={i} value={i + 1}>Buổi {i + 1}: {l.title}</option>)}</select>
              <button aria-label="Buổi sau" disabled={cls.lesson >= lessons.length} onClick={() => void patch({ lesson: cls.lesson + 1 })}>›</button>
            </div>
            <p className="ch-hint">Màn hình học viên tự chuyển theo buổi bạn chọn.</p>
            <div className="ch-row">
              <a className="ch-btn-ghost" href={`/online?course=${cls.course}&lesson=${cls.lesson}`} target="_blank" rel="noopener">Xem bài học</a>
              {cls.course === 'Basic' && <a className="ch-btn-ghost" href={`/online/present?course=Basic&lesson=${cls.lesson}`} target="_blank" rel="noopener">▶ Trình chiếu</a>}
            </div>
          </section>

          <Notice value={cls.notice} onSend={t => void patch({ notice: t })} />

          <section className="ch-panel">
            <h3>Đồng hồ cả lớp</h3>
            {cls.timer_end && left > 0 ? <>
              <p className="ch-timer">{clock(left)}</p>
              <div className="ch-row"><button className="ch-btn-ghost" onClick={() => void patch({ timer_end: new Date(Date.parse(cls.timer_end!) + 60_000).toISOString() })}>+1 phút</button><button className="ch-btn-ghost" onClick={() => void patch({ timer_end: null })}>Dừng</button></div>
            </> : <>
              {cls.timer_end && <p className="ch-timer is-up">Hết giờ!</p>}
              <div className="ch-row">{[2, 5, 10, 15].map(m => <button key={m} className="ch-btn-ghost" onClick={() => void patch({ timer_end: new Date(Date.now() + m * 60_000).toISOString() })}>{m} phút</button>)}</div>
            </>}
            <p className="ch-hint">Đồng hồ hiện trên màn hình của mọi học viên.</p>
          </section>

          <section className="ch-panel">
            <label className="ch-toggle"><input type="checkbox" checked={cls.open} onChange={e => void patch({ open: e.target.checked })} /><span><b>{cls.open ? 'Lớp đang mở' : 'Lớp đang đóng'}</b><small>{cls.open ? 'Học viên vào lớp và lưu code được.' : 'Học viên mới không vào được, không lưu code mới.'}</small></span></label>
          </section>
        </aside>

        <div className="ch-seats-wrap">
          {help.length > 0 && <section className="ch-help">
            <h3>🙋 Cần giúp ({help.length})</h3>
            {help.map(s => <div key={s.name} className="ch-help-item">
              <Avatar name={s.name} /><div><b>{s.name}</b><small>{s.student!.help_note || 'Giơ tay'} · {ago(s.student!.help_at!)}</small></div>
              <button className="ch-btn" onClick={async () => { try { await clearHelp(s.student!.id); void refresh(); } catch (e) { setError(errorText(e)); } }}>Đã giúp</button>
            </div>)}
          </section>}

          {seats.length === 0 ? <section className="ch-panel ch-empty-seats">
            <h3>Chưa có học viên</h3><p className="ch-muted">Mời các em vào lớp bằng mã, link hoặc QR.</p>
            <button className="ch-btn" onClick={() => setInvite(true)}>Mời học viên</button>
          </section> : <ul className="ch-seats">
            {seats.map(s => <li key={s.name}>
              <button className={'ch-seat is-' + s.state} onClick={() => s.student && setOpen({ name: s.name, studentId: s.student.id, lesson: cls.lesson })} disabled={!s.student}>
                <Avatar name={s.name} online={!!s.student && now - Date.parse(s.student.seen_at) < ONLINE_MS} />
                <b>{s.name}</b>
                <span className="ch-seat-state">{LABEL[s.state]}</span>
                {s.work && s.work.stars > 0 && <span className="ch-stars" aria-label={`${s.work.stars} sao`}>{'★'.repeat(s.work.stars)}</span>}
              </button>
            </li>)}
          </ul>}
          <p className="ch-hint ch-legend">{(['working', 'draft', 'done', 'help', 'idle', 'away'] as Seat['state'][]).map(k => <span key={k} className={'is-' + k}>{LABEL[k]}</span>)}</p>
        </div>
      </div>
    </>}

    {tab === 'progress' && <Progress cls={cls} seats={seats} students={students} work={work} onOpen={setOpen} />}

    {tab === 'settings' && <Settings cls={cls} patch={patch} onRename={onRename} setError={setError}
      onDelete={async () => { if (!confirm(`Xoá lớp online ${formatCode(cls.code)}? Mã lớp ngừng hoạt động và toàn bộ bài code đã nộp bị xoá. Điểm thưởng trên máy này vẫn giữ.`)) return; try { await deleteClass(cls.id); onUnlink(); notify('Đã xoá lớp online.'); } catch (e) { setError(errorText(e)); } }}
      onRemove={async (s) => { if (!confirm(`Xoá ${s.name} khỏi lớp online? Bài code của em cũng bị xoá.`)) return; try { await removeStudent(s.id); void refresh(); } catch (e) { setError(errorText(e)); } }}
      students={students} />}

    {invite && <Invite cls={cls} onClose={() => setInvite(false)} notify={notify} />}
    {open && <Review cls={cls} target={open} work={work} students={students} onClose={() => setOpen(null)} onLesson={l => setOpen({ ...open, lesson: l })} onSaved={() => { void refresh(); notify('Đã gửi nhận xét.'); }} setError={setError} />}
  </>;
}

const LABEL: Record<Seat['state'], string> = { away: 'Chưa vào', help: 'Cần giúp', done: 'Đã nộp', draft: 'Đang lưu nháp', working: 'Đang làm', idle: 'Đã rời' };
const order = (s: Seat['state']) => ['help', 'working', 'draft', 'done', 'idle', 'away'].indexOf(s);

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: string }) {
  return <div className="ch-stat"><strong style={tone ? { color: tone } : undefined}>{value}</strong><span>{label}</span></div>;
}
export function Avatar({ name, online, size = 40 }: { name: string; online?: boolean; size?: number }) {
  return <span className="ch-avatar" style={{ background: tone(name), width: size, height: size, fontSize: size * .38 }} aria-hidden="true">{initials(name)}{online !== undefined && <i className={online ? 'is-on' : ''} />}</span>;
}

function Notice({ value, onSend }: { value: string; onSend: (t: string) => void }) {
  const [text, setText] = useState(value); useEffect(() => setText(value), [value]);
  return <section className="ch-panel">
    <h3>Lời nhắn cho cả lớp</h3>
    <textarea value={text} maxLength={500} rows={3} onChange={e => setText(e.target.value)} placeholder="Ví dụ: Mở RoboCode, làm nhiệm vụ 1 rồi bấm Nộp bài." />
    <div className="ch-row"><button className="ch-btn" disabled={text.trim() === value.trim()} onClick={() => onSend(text.trim())}>Gửi lời nhắn</button>{value && <button className="ch-btn-ghost" onClick={() => onSend('')}>Gỡ</button>}</div>
  </section>;
}

function Progress({ cls, seats, students, work, onOpen }: { cls: CloudClass; seats: Seat[]; students: CloudStudent[]; work: CloudWork[]; onOpen: (t: { name: string; studentId?: string; lesson: number }) => void }) {
  const lessons = lessonsOf(cls.course);
  const upTo = Math.min(lessons.length, Math.max(cls.lesson, ...work.map(w => w.lesson)));
  const cols = Array.from({ length: upTo }, (_, i) => i + 1);
  const byName = new Map(students.map(s => [s.name.toLowerCase(), s]));
  return <section className="ch-panel ch-progress">
    <div className="ch-panel-head"><h3>Tiến độ theo buổi</h3><p className="ch-hint"><span className="ch-cell is-done">✓</span> đã nộp <span className="ch-cell is-draft">•</span> lưu nháp <span className="ch-cell" /> chưa làm · Bấm ô để xem code.</p></div>
    <div className="ch-grid-scroll"><table>
      <thead><tr><th>Học viên</th>{cols.map(l => <th key={l} className={l === cls.lesson ? 'is-now' : ''} title={lessonTitle(cls.course, l)}>B{l}</th>)}<th>Đã nộp</th></tr></thead>
      <tbody>{seats.map(s => { const st = byName.get(s.name.toLowerCase()); const mine = st ? work.filter(w => w.student_id === st.id) : [];
        return <tr key={s.name}><th><Avatar name={s.name} size={26} /> {s.name}</th>
          {cols.map(l => { const w = mine.find(x => x.lesson === l); return <td key={l} className={l === cls.lesson ? 'is-now' : ''}>
            <button className={'ch-cell' + (w ? (w.submitted ? ' is-done' : ' is-draft') : '')} disabled={!w} onClick={() => st && onOpen({ name: s.name, studentId: st.id, lesson: l })} aria-label={`${s.name} buổi ${l}: ${w ? (w.submitted ? 'đã nộp' : 'nháp') : 'chưa làm'}`}>{w ? (w.submitted ? (w.stars ? '★'.repeat(w.stars) : '✓') : '•') : ''}</button>
          </td>; })}
          <td><b>{mine.filter(w => w.submitted).length}</b>/{upTo}</td></tr>; })}</tbody>
    </table></div>
    {seats.length === 0 && <p className="ch-muted">Chưa có học viên.</p>}
  </section>;
}

function Review({ cls, target, work, students, onClose, onLesson, onSaved, setError }: { cls: CloudClass; target: { name: string; studentId?: string; lesson: number }; work: CloudWork[]; students: CloudStudent[]; onClose: () => void; onLesson: (l: number) => void; onSaved: () => void; setError: (e: string) => void }) {
  const mine = work.filter(w => w.student_id === target.studentId).sort((a, b) => a.lesson - b.lesson);
  const w = mine.find(x => x.lesson === target.lesson), st = students.find(s => s.id === target.studentId);
  const [stars, setStars] = useState(w?.stars ?? 0), [text, setText] = useState(w?.feedback ?? ''), [busy, setBusy] = useState(false);
  useEffect(() => { setStars(w?.stars ?? 0); setText(w?.feedback ?? ''); }, [w?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  return <div className="ch-drawer-bg" onClick={onClose}>
    <aside className="ch-drawer" role="dialog" aria-modal="true" aria-label={`Bài của ${target.name}`} onClick={e => e.stopPropagation()}>
      <header><Avatar name={target.name} size={44} /><div><h2>{target.name}</h2><p className="ch-muted">{st ? (Date.now() - Date.parse(st.seen_at) < ONLINE_MS ? 'Đang online' : `Hoạt động ${ago(st.seen_at)}`) : ''}</p></div><button className="ch-x" onClick={onClose} aria-label="Đóng">×</button></header>
      {mine.length > 0 && <div className="ch-chips">{mine.map(x => <button key={x.lesson} aria-pressed={x.lesson === target.lesson} onClick={() => onLesson(x.lesson)}>B{x.lesson}{x.submitted ? ' ✓' : ''}</button>)}</div>}
      <h3>Buổi {target.lesson}: {lessonTitle(cls.course, target.lesson)}</h3>
      {w ? <>
        <p className="ch-muted">{w.submitted ? '✓ Đã nộp' : 'Bản nháp'} · lưu {ago(w.updated_at)}</p>
        <pre className="ch-code">{w.code || '(trống)'}</pre>
        <div className="ch-review">
          <h3>Nhận xét</h3>
          <div className="ch-starpick" role="radiogroup" aria-label="Số sao">{[1, 2, 3].map(n => <button key={n} role="radio" aria-checked={stars === n} className={n <= stars ? 'is-on' : ''} onClick={() => setStars(stars === n ? 0 : n)} aria-label={`${n} sao`}>★</button>)}</div>
          <div className="ch-quick">{['Rất tốt! 👏', 'Code gọn gàng', 'Thử thêm vòng lặp', 'Kiểm tra lại cảm biến', 'Chạy thử trên sân 3D nhé'].map(t => <button key={t} onClick={() => setText(text ? `${text} ${t}` : t)}>{t}</button>)}</div>
          <textarea rows={3} maxLength={1000} value={text} onChange={e => setText(e.target.value)} placeholder="Lời nhận xét học viên sẽ thấy" />
          <button className="ch-btn" disabled={busy} onClick={async () => { setBusy(true); try { await reviewWork(w.id, stars, text.trim()); onSaved(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); } }}>{busy ? 'Đang gửi…' : 'Gửi nhận xét'}</button>
          {w.reviewed_at && <p className="ch-hint">Đã nhận xét {ago(w.reviewed_at)}.</p>}
        </div>
      </> : <p className="ch-muted">Em chưa lưu code cho buổi này.</p>}
    </aside>
  </div>;
}

function Invite({ cls, onClose, notify }: { cls: CloudClass; onClose: () => void; notify: (t: string) => void }) {
  const link = joinLink(cls.code), qr = useQr(link);
  const [big, setBig] = useState(false);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  async function copy(text: string, what: string) { try { await navigator.clipboard.writeText(text); notify(`Đã chép ${what}.`); } catch { notify('Trình duyệt chặn sao chép, hãy chép thủ công.'); } }
  async function share() {
    const text = `Vào lớp ${cls.name} (mindX Robotics): mở ${link} hoặc vào ${location.origin}/classroom/join và nhập mã ${formatCode(cls.code)}.`;
    if (navigator.share) { try { await navigator.share({ title: cls.name, text, url: link }); return; } catch { /* cancelled */ } }
    await copy(text, 'lời mời');
  }
  async function cards() {
    const names = cls.roster.length ? cls.roster : [''];
    const items = await Promise.all(names.map(async n => ({ n, src: await qrOf(joinLink(cls.code, n || undefined), 300) })));
    const w = window.open('', '_blank'); if (!w) { notify('Trình duyệt chặn cửa sổ in. Cho phép pop-up rồi thử lại.'); return; }
    const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
    w.document.write(`<!doctype html><meta charset="utf-8"><title>Thẻ vào lớp ${esc(cls.name)}</title><style>body{font-family:Segoe UI,Arial,sans-serif;margin:12mm;color:#173b34}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:6mm}.c{border:1.5px dashed #9bb0a6;border-radius:4mm;padding:5mm;text-align:center;break-inside:avoid}.c img{width:38mm;height:38mm}.n{font-size:16pt;font-weight:800;margin:2mm 0}.k{font-size:9pt;color:#5f716a}.code{font-size:14pt;font-weight:800;letter-spacing:2px}@media print{.p{display:none}}</style><p class="p"><button onclick="print()">In thẻ</button></p><div class="g">${items.map(i => `<div class="c"><div class="k">${esc(cls.name)}</div><div class="n">${esc(i.n || 'Học viên')}</div><img src="${i.src}" alt=""><div class="k">Quét để vào lớp · Mã</div><div class="code">${formatCode(cls.code)}</div></div>`).join('')}</div>`);
    w.document.close();
  }
  return <div className={'ch-modal-bg' + (big ? ' is-big' : '')} onClick={onClose}>
    <div className="ch-modal ch-invite" role="dialog" aria-modal="true" aria-label="Mời học viên" onClick={e => e.stopPropagation()}>
      <button className="ch-x" onClick={onClose} aria-label="Đóng">×</button>
      {big ? <div className="ch-project">
        <p className="ch-kicker">Vào lớp {cls.name}</p>
        {qr && <img src={qr} alt={`QR vào lớp ${cls.name}`} />}
        <ol><li>Quét QR bằng máy tính bảng / điện thoại, hoặc mở <b>{location.host}/classroom/join</b></li><li>Nhập mã lớp</li></ol>
        <strong className="ch-bigcode">{formatCode(cls.code)}</strong>
        <p>Rồi chọn tên của em ✨</p>
        <button className="ch-btn-ghost" onClick={() => setBig(false)}>Thu nhỏ</button>
      </div> : <>
        <p className="ch-kicker">Mời học viên</p>
        <h2>{cls.name}</h2>
        <div className="ch-invite-body">
          {qr && <img className="ch-qr" src={qr} alt={`QR vào lớp ${cls.name}`} />}
          <div>
            <p className="ch-muted">Mã lớp</p>
            <button className="ch-code" onClick={() => copy(cls.code, 'mã lớp')} title="Chép mã">{formatCode(cls.code)}</button>
            <p className="ch-muted">Link vào lớp</p>
            <div className="ch-linkrow"><input readOnly value={link} onFocus={e => e.target.select()} aria-label="Link vào lớp" /><button className="ch-btn-ghost" onClick={() => copy(link, 'link')}>Chép</button></div>
          </div>
        </div>
        <div className="ch-invite-actions">
          <button className="ch-btn" onClick={() => setBig(true)}>📺 Chiếu cho cả lớp</button>
          <button className="ch-btn-ghost" onClick={share}>📤 Gửi link (Zalo, Messenger…)</button>
          {qr && <a className="ch-btn-ghost" href={qr} download={`qr-lop-${cls.code}.png`}>⬇ Tải ảnh QR</a>}
          <button className="ch-btn-ghost" onClick={() => void cards()}>🖨 In thẻ QR từng em</button>
        </div>
        <p className="ch-hint">Thẻ QR của từng em mở thẳng tên em trong lớp, rất tiện cho học viên nhỏ chưa gõ chữ nhanh.</p>
      </>}
    </div>
  </div>;
}

function Settings({ cls, patch, onRename, onDelete, onRemove, students, setError }: { cls: CloudClass; patch: (p: Partial<CloudClass>) => Promise<void>; onRename: (n: string) => void; onDelete: () => void; onRemove: (s: CloudStudent) => void; students: CloudStudent[]; setError: (e: string) => void }) {
  const [name, setName] = useState(cls.name), [roster, setRoster] = useState(cls.roster.join('\n'));
  const names = roster.split(/[\n,]/).map(s => s.trim()).filter(Boolean);
  return <div className="ch-settings">
    <section className="ch-panel">
      <h3>Thông tin lớp</h3>
      <label className="ch-field">Tên lớp<input value={name} maxLength={100} onChange={e => setName(e.target.value)} /></label>
      <label className="ch-field">Nền tảng<select value={cls.platform} onChange={e => void patch({ platform: e.target.value as PlatformId })}>{platforms.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="ch-field">Khoá học<select value={cls.course} onChange={e => void patch({ course: e.target.value as CourseId, lesson: 1 })}>{courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <button className="ch-btn" disabled={!name.trim() || name.trim() === cls.name} onClick={() => { void patch({ name: name.trim() }); onRename(name.trim()); }}>Lưu tên lớp</button>
    </section>
    <section className="ch-panel">
      <h3>Danh sách tên ({names.length})</h3>
      <p className="ch-hint">Mỗi dòng một tên. Học viên chọn tên trong danh sách này khi vào lớp.</p>
      <textarea rows={8} value={roster} onChange={e => setRoster(e.target.value)} />
      <button className="ch-btn" onClick={() => { if (names.length > 200) { setError('Tối đa 200 tên.'); return; } void patch({ roster: [...new Set(names.map(n => n.slice(0, 60)))] }); }}>Lưu danh sách</button>
    </section>
    {students.length > 0 && <section className="ch-panel">
      <h3>Học viên đã vào ({students.length})</h3>
      <ul className="ch-list">{students.map(s => <li key={s.id}><Avatar name={s.name} size={28} /> {s.name} <span className="ch-muted">· vào {ago(s.joined_at)}</span><button className="ch-link ch-danger" onClick={() => onRemove(s)}>Xoá</button></li>)}</ul>
    </section>}
    <section className="ch-panel ch-dangerzone">
      <h3>Xoá lớp online</h3>
      <p className="ch-hint">Mã lớp ngừng hoạt động, bài nộp trên máy chủ bị xoá. Điểm thưởng trên máy này vẫn giữ.</p>
      <button className="ch-btn-danger" onClick={onDelete}>Xoá lớp online {formatCode(cls.code)}</button>
    </section>
  </div>;
}
