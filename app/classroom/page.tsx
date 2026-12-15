'use client';
// Lớp học online: teacher hub. Classes live on this device (points, badges in /classroom/points)
// and each one can be opened online with a class code that students join from a link or QR.
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import MindxLogo from '../mindx-logo';
import { useRoboticsAuth } from '../../lib/robotics/use-auth';
import { roboticsClient } from '../../lib/robotics/supabase';
import { courses, platforms, type CourseId, type PlatformId } from '../online/model';
import { characters } from './characters';
import { KEY, room as newRoom, uid, valid, type Data, type Room } from './model';
import { createClass, errorText, formatCode, lessonsOf } from './online-api';
import { Avatar, LiveClass } from './live';
import './hub.css';

export default function ClassroomHub() {
  const { user, loading } = useRoboticsAuth();
  const [data, setData] = useState<Data>({ version: 1, rooms: [] }), [ready, setReady] = useState(false), [active, setActive] = useState('');
  const [wizard, setWizard] = useState(false), [notice, setNotice] = useState(''), [blocked, setBlocked] = useState(false), [menu, setMenu] = useState(false);
  const current = useRef(data);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { const parsed = JSON.parse(raw); if (!valid(parsed)) throw Error(); current.current = parsed; setData(parsed); const want = new URLSearchParams(location.search).get('class'); setActive(parsed.rooms.find((r: Room) => r.id === want)?.id || parsed.rooms[0]?.id || ''); }
    } catch { setBlocked(true); setNotice('Không đọc được dữ liệu lớp trên máy này. Hãy xuất bản sao lưu ở trang Điểm thưởng trước khi sửa.'); }
    setReady(true);
  }, []);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(''), 4000); return () => clearTimeout(t); }, [notice]);

  const save = useCallback((next: Data) => {
    if (blocked || !valid(next)) { setNotice('Không lưu được: dữ liệu không hợp lệ hoặc bộ nhớ trình duyệt bị chặn.'); return false; }
    try { localStorage.setItem(KEY, JSON.stringify(next)); current.current = next; setData(next); return true; } catch { setNotice('Bộ nhớ trình duyệt đầy hoặc bị chặn.'); return false; }
  }, [blocked]);
  const update = (id: string, fn: (r: Room) => Room) => save({ ...current.current, rooms: current.current.rooms.map(r => r.id === id ? fn(r) : r) });
  const pick = (id: string) => { setActive(id); setMenu(false); history.replaceState(null, '', `/classroom?class=${id}`); };

  const r = data.rooms.find(x => x.id === active);
  return <main className="ch">
    <header className="ch-top">
      <button className="ch-menu" onClick={() => setMenu(m => !m)} aria-expanded={menu} aria-label="Danh sách lớp">☰</button>
      <Link href="/" aria-label="mindX"><MindxLogo /></Link>
      <strong className="ch-product">Lớp học Robotics</strong>
      <nav className="ch-topnav">
        <Link href="/online">Lộ trình</Link>
        <Link href="/classroom/join">Trang học viên</Link>
        {loading ? null : user ? <span className="ch-user" title={user.email ?? ''}><Avatar name={(user.user_metadata?.full_name as string) || user.email || 'GV'} size={30} /><button className="ch-link" onClick={() => void roboticsClient().auth.signOut()}>Đăng xuất</button></span>
          : <Link className="ch-btn ch-btn-sm" href="/account?next=/classroom">Đăng nhập</Link>}
      </nav>
    </header>

    <div className="ch-shell">
      <aside className={'ch-side' + (menu ? ' is-open' : '')}>
        <button className="ch-btn ch-new" onClick={() => setWizard(true)} disabled={!ready}>＋ Tạo lớp mới</button>
        <p className="ch-side-k">Lớp của tôi</p>
        <ul className="ch-classes">{data.rooms.map(c => <li key={c.id}><button aria-current={c.id === active} onClick={() => pick(c.id)}>
          <span className="ch-dotlive" data-on={!!c.cloud} />
          <span><b>{c.name}</b><small>{c.cloud ? `Mã ${formatCode(c.cloud.code)}` : 'Chưa mở online'} · {c.students.length} em</small></span>
        </button></li>)}</ul>
        {ready && data.rooms.length === 0 && <p className="ch-hint">Chưa có lớp nào.</p>}
      </aside>

      <section className="ch-main">
        {notice && <p className="ch-toast" role="status">{notice}</p>}
        {!ready ? <p className="ch-muted">Đang tải…</p>
          : !r ? <Welcome onCreate={() => setWizard(true)} />
          : <>
            <div className="ch-quicklinks">
              <Link className="ch-btn-ghost ch-btn-sm" href={`/classroom/points?room=${r.id}`}>🏅 Điểm thưởng · Điểm danh · Vòng quay</Link>
            </div>
            {r.cloud ? (loading ? <p className="ch-muted">Đang kiểm tra tài khoản…</p> : !user ? <SignIn room={r} />
              : <LiveClass key={r.cloud.id} room={r} notify={setNotice} onRename={n => update(r.id, x => ({ ...x, name: n.slice(0, 100) }))} onUnlink={() => update(r.id, x => ({ ...x, cloud: undefined }))} />)
              : <GoOnline room={r} signedIn={!!user} loading={loading} onOnline={cloud => { update(r.id, x => ({ ...x, cloud })); setNotice(`Đã mở lớp online, mã ${formatCode(cloud.code)}.`); }} />}
          </>}
      </section>
    </div>

    {wizard && <Wizard signedIn={!!user} onClose={() => setWizard(false)} onCreate={async (f) => {
      const local: Room = { ...newRoom(f.name), students: f.roster.map((name, i) => ({ id: uid(), name: name.slice(0, 100), avatar: { kind: 'robot' as const, color: '#a6cf82', hat: false, character: characters[i % characters.length].id }, badges: [] })) };
      let cloudError = '';
      if (user) { try { const c = await createClass(f.name, f.roster, f.platform, f.course, f.lesson); local.cloud = { id: c.id, code: c.code }; } catch (e) { cloudError = errorText(e); } }
      if (!save({ ...current.current, rooms: [...current.current.rooms, local] })) return 'Không lưu được lớp trên máy này.';
      pick(local.id); setWizard(false);
      setNotice(local.cloud ? `Đã tạo lớp, mã ${formatCode(local.cloud.code)}. Bấm vào mã để mời học viên.` : cloudError ? `Đã tạo lớp trên máy này, chưa mở online được: ${cloudError}` : 'Đã tạo lớp. Đăng nhập để mở lớp online.');
      return '';
    }} />}
  </main>;
}

function Welcome({ onCreate }: { onCreate: () => void }) {
  return <div className="ch-welcome">
    <p className="ch-kicker">Lớp học Robotics online</p>
    <h1>Dạy cả lớp lập trình robot,<br />theo dõi từng em theo thời gian thực.</h1>
    <ol className="ch-steps">
      <li><b>1</b><span><strong>Tạo lớp</strong>Chọn VEX GO, VEX IQ hoặc LEGO và buổi học.</span></li>
      <li><b>2</b><span><strong>Mời học viên</strong>Chiếu mã lớp và QR, gửi link qua Zalo, hoặc in thẻ QR cho từng em.</span></li>
      <li><b>3</b><span><strong>Dạy và theo dõi</strong>Xem ai đang làm, ai cần giúp, đọc code đã nộp và chấm sao ngay.</span></li>
    </ol>
    <button className="ch-btn ch-btn-lg" onClick={onCreate}>＋ Tạo lớp đầu tiên</button>
  </div>;
}

function SignIn({ room }: { room: Room }) {
  return <div className="ch-panel ch-center">
    <h2>{room.name}</h2>
    <p className="ch-muted">Lớp này đang mở online với mã <b>{formatCode(room.cloud!.code)}</b>. Đăng nhập tài khoản giáo viên đã tạo lớp để theo dõi học viên.</p>
    <Link className="ch-btn" href="/account?next=/classroom">Đăng nhập</Link>
  </div>;
}

function GoOnline({ room, signedIn, loading, onOnline }: { room: Room; signedIn: boolean; loading: boolean; onOnline: (c: { id: string; code: string }) => void }) {
  const [f, setF] = useState<{ platform: PlatformId; course: CourseId; lesson: number }>({ platform: 'vexgo', course: 'Basic', lesson: 1 });
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  return <div className="ch-panel ch-golive">
    <p className="ch-kicker">{room.name}</p>
    <h2>Mở lớp online để học viên vào học</h2>
    <p className="ch-muted">Lớp có {room.students.length} học viên trên máy này. Khi mở online, lớp có mã riêng để các em vào từ máy tính bảng hoặc điện thoại.</p>
    {loading ? null : !signedIn ? <Link className="ch-btn" href="/account?next=/classroom">Đăng nhập để mở lớp online</Link> : <>
      <PlatformPick value={f.platform} onChange={platform => setF({ ...f, platform })} />
      <CourseLesson course={f.course} lesson={f.lesson} onChange={(course, lesson) => setF({ ...f, course, lesson })} />
      {error && <p className="ch-alert">{error}</p>}
      <button className="ch-btn ch-btn-lg" disabled={busy} onClick={async () => { setBusy(true); setError(''); try { const c = await createClass(room.name, room.students.map(s => s.name), f.platform, f.course, f.lesson); onOnline({ id: c.id, code: c.code }); } catch (e) { setError(errorText(e)); } finally { setBusy(false); } }}>{busy ? 'Đang tạo mã…' : 'Tạo mã lớp'}</button>
    </>}
  </div>;
}

function PlatformPick({ value, onChange }: { value: PlatformId; onChange: (p: PlatformId) => void }) {
  return <div className="ch-plats" role="radiogroup" aria-label="Nền tảng">{platforms.map(p => <button key={p.id} role="radio" aria-checked={value === p.id} onClick={() => onChange(p.id)}>
    <span className="ch-plat-swatch" style={{ background: p.color }} /><b>{p.name}</b><small>{p.kit}</small></button>)}</div>;
}
function CourseLesson({ course, lesson, onChange }: { course: CourseId; lesson: number; onChange: (c: CourseId, l: number) => void }) {
  return <div className="ch-two">
    <label className="ch-field">Khoá học<select value={course} onChange={e => onChange(e.target.value as CourseId, 1)}>{courses.map(c => <option key={c.id} value={c.id}>{c.name} · {c.level}</option>)}</select></label>
    <label className="ch-field">Bắt đầu từ buổi<select value={lesson} onChange={e => onChange(course, Number(e.target.value))}>{lessonsOf(course).map((l, i) => <option key={i} value={i + 1}>Buổi {i + 1}: {l.title}</option>)}</select></label>
  </div>;
}

type Form = { name: string; platform: PlatformId; course: CourseId; lesson: number; roster: string[] };
function Wizard({ signedIn, onClose, onCreate }: { signedIn: boolean; onClose: () => void; onCreate: (f: Form) => Promise<string> }) {
  const [step, setStep] = useState(1), [name, setName] = useState(''), [platform, setPlatform] = useState<PlatformId>('vexgo'), [course, setCourse] = useState<CourseId>('Basic'), [lesson, setLesson] = useState(1), [text, setText] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const roster = [...new Set(text.split(/[\n,;]/).map(s => s.trim().slice(0, 60)).filter(Boolean))];
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  return <div className="ch-modal-bg" onClick={onClose}>
    <div className="ch-modal ch-wizard" role="dialog" aria-modal="true" aria-label="Tạo lớp mới" onClick={e => e.stopPropagation()}>
      <button className="ch-x" onClick={onClose} aria-label="Đóng">×</button>
      <ol className="ch-wsteps">{['Thông tin lớp', 'Học viên'].map((t, i) => <li key={t} className={step === i + 1 ? 'is-on' : step > i + 1 ? 'is-done' : ''}>{i + 1}. {t}</li>)}</ol>
      {step === 1 ? <form onSubmit={e => { e.preventDefault(); if (name.trim()) setStep(2); }}>
        <label className="ch-field">Tên lớp<input autoFocus value={name} maxLength={100} onChange={e => setName(e.target.value)} placeholder="Ví dụ: Robotics T7 · Ca sáng" /></label>
        <p className="ch-label">Nền tảng lập trình</p>
        <PlatformPick value={platform} onChange={setPlatform} />
        <CourseLesson course={course} lesson={lesson} onChange={(c, l) => { setCourse(c); setLesson(l); }} />
        <div className="ch-wfoot"><button type="button" className="ch-btn-ghost" onClick={onClose}>Huỷ</button><button className="ch-btn" disabled={!name.trim()}>Tiếp tục →</button></div>
      </form> : <div>
        <label className="ch-field">Danh sách học viên <small>(mỗi dòng một tên, có thể dán từ Excel)</small><textarea autoFocus rows={9} value={text} onChange={e => setText(e.target.value)} placeholder={'Nguyễn Minh An\nTrần Gia Bình\nLê Bảo Chi'} /></label>
        <p className="ch-hint">{roster.length ? `${roster.length} học viên.` : 'Có thể để trống: học viên tự nhập tên khi vào lớp.'}{!signedIn && ' Bạn chưa đăng nhập nên lớp chỉ lưu trên máy này; đăng nhập để có mã lớp online.'}</p>
        {error && <p className="ch-alert">{error}</p>}
        <div className="ch-wfoot"><button className="ch-btn-ghost" onClick={() => setStep(1)}>← Quay lại</button>
          <button className="ch-btn" disabled={busy || roster.length > 200} onClick={async () => { setBusy(true); setError(await onCreate({ name: name.trim(), platform, course, lesson, roster })); setBusy(false); }}>{busy ? 'Đang tạo…' : signedIn ? 'Tạo lớp & mã lớp' : 'Tạo lớp'}</button></div>
      </div>}
    </div>
  </div>;
}
