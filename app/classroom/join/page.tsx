'use client';
// Student side: enter or scan the class code, pick your name, then learn, code, hand in and ask for help.
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import MindxLogo from '../../mindx-logo';
import { catalog, lines, missionId, platforms, savePlatform } from '../../online/model';
import { Avatar } from '../live';
import { classMe, cleanCode, errorText, formatCode, joinClass, lessonTitle, platformName, previewClass, raiseHand, rememberToken, saveWork, savedToken, type Me, type Preview } from '../online-api';
import './join.css';

type Phase = { k: 'code' } | { k: 'name'; code: string; preview: Preview; suggest?: string } | { k: 'class'; code: string; token: string };

export default function JoinClass() {
  const [phase, setPhase] = useState<Phase>({ k: 'code' });
  const [codeText, setCodeText] = useState(''), [name, setName] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');

  const lookUp = useCallback(async (raw: string, suggest?: string) => {
    const code = cleanCode(raw); if (code.length !== 6) { setError('Mã lớp gồm 6 ký tự, ví dụ ABC 234.'); return; }
    setBusy(true); setError('');
    try {
      const token = savedToken(code);
      if (token && await classMe(token)) { setPhase({ k: 'class', code, token }); return; }
      if (token) rememberToken(code, null);
      const preview = await previewClass(code);
      if (!preview) { setError('Không tìm thấy lớp với mã này, hoặc lớp đang đóng. Hỏi lại thầy cô nhé.'); return; }
      setPhase({ k: 'name', code, preview, suggest: suggest && preview.roster.find(n => n.toLowerCase() === suggest.toLowerCase()) });
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }, []);

  useEffect(() => {
    const q = new URLSearchParams(location.search), code = q.get('code');
    if (code) { setCodeText(formatCode(cleanCode(code))); void lookUp(code, q.get('name') ?? undefined); }
  }, [lookUp]);

  async function join(n: string) {
    if (phase.k !== 'name') return;
    const clean = n.trim(); if (!clean) { setError('Nhập tên của em nhé.'); return; }
    setBusy(true); setError('');
    try { const r = await joinClass(phase.code, clean); rememberToken(r.code, r.token); history.replaceState(null, '', `/classroom/join?code=${r.code}`); setPhase({ k: 'class', code: r.code, token: r.token }); }
    catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  return <main className="jc">
    <header className="jc-bar"><Link href="/" aria-label="mindX"><MindxLogo /></Link><strong>Lớp học Robotics</strong></header>

    {phase.k === 'code' && <section className="jc-card jc-narrow jc-enter">
      <div className="jc-robot" aria-hidden="true">🤖</div>
      <h1>Vào lớp học</h1>
      <p className="jc-muted">Nhập mã 6 ký tự thầy cô cho, hoặc quét mã QR trên màn hình.</p>
      <form onSubmit={e => { e.preventDefault(); void lookUp(codeText); }}>
        <input className="jc-code" value={codeText} onChange={e => { const c = cleanCode(e.target.value); setCodeText(c.length > 3 ? formatCode(c) : c); }} placeholder="ABC 234" autoCapitalize="characters" autoComplete="off" spellCheck={false} aria-label="Mã lớp" autoFocus />
        {error && <p className="jc-error" role="alert">{error}</p>}
        <button className="jc-btn jc-btn-lg" disabled={busy || cleanCode(codeText).length !== 6}>{busy ? 'Đang tìm lớp…' : 'Vào lớp →'}</button>
      </form>
    </section>}

    {phase.k === 'name' && <section className="jc-card jc-narrow">
      <p className="jc-k">{platformName(phase.preview.platform)} · Mã {formatCode(phase.code)}</p>
      <h1>{phase.preview.name}</h1>
      {phase.suggest ? <div className="jc-confirm">
        <Avatar name={phase.suggest} size={88} />
        <p className="jc-big">Em là <b>{phase.suggest}</b>?</p>
        <button className="jc-btn jc-btn-lg" disabled={busy} onClick={() => void join(phase.suggest!)}>Đúng, vào lớp</button>
        <button className="jc-link" onClick={() => setPhase({ ...phase, suggest: undefined })}>Không phải em</button>
      </div> : <>
        <p className="jc-muted">Em là ai? Bấm vào tên của em.</p>
        {phase.preview.roster.length > 0 && <div className="jc-names">{phase.preview.roster.map(n => <button key={n} onClick={() => void join(n)} disabled={busy}><Avatar name={n} size={44} /><span>{n}</span></button>)}</div>}
        <form className="jc-new" onSubmit={e => { e.preventDefault(); void join(name); }}>
          <label htmlFor="jc-name">{phase.preview.roster.length ? 'Không thấy tên em? Nhập tên:' : 'Nhập họ tên của em:'}</label>
          <div><input id="jc-name" value={name} maxLength={60} onChange={e => setName(e.target.value)} placeholder="Họ và tên" autoComplete="name" /><button className="jc-btn" disabled={busy || !name.trim()}>Vào lớp</button></div>
        </form>
      </>}
      {error && <p className="jc-error" role="alert">{error}</p>}
      <button className="jc-link" onClick={() => { setPhase({ k: 'code' }); setError(''); history.replaceState(null, '', '/classroom/join'); }}>← Nhập mã khác</button>
    </section>}

    {phase.k === 'class' && <ClassSpace code={phase.code} token={phase.token} onLeave={() => { rememberToken(phase.code, null); setPhase({ k: 'code' }); setCodeText(''); history.replaceState(null, '', '/classroom/join'); }} />}
  </main>;
}

type Save = 'saved' | 'dirty' | 'saving' | 'error';
function ClassSpace({ code, token, onLeave }: { code: string; token: string; onLeave: () => void }) {
  const [me, setMe] = useState<Me | null>(null), [error, setError] = useState(''), [lost, setLost] = useState(false);
  const [lesson, setLesson] = useState(0), [draft, setDraft] = useState(''), [state, setState] = useState<Save>('saved'), [savedAt, setSavedAt] = useState(''), [submitted, setSubmitted] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false), [helpNote, setHelpNote] = useState(''), [now, setNow] = useState(() => Date.now()), [cheer, setCheer] = useState(false);
  const dirty = useRef(false), lessonRef = useRef(0), timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try {
      const m = await classMe(token);
      if (!m) { setLost(true); return; }
      setMe(m); setError(''); savePlatform(m.platform);
      // Load saved code when the lesson changes, but never overwrite what the student is typing.
      if (m.lesson !== lessonRef.current || !dirty.current) {
        const w = m.work.find(x => x.lesson === m.lesson);
        setDraft(w?.code ?? ''); setSavedAt(w?.updated_at ?? ''); setSubmitted(!!w?.submitted); dirty.current = false; setState('saved');
      }
      lessonRef.current = m.lesson; setLesson(m.lesson);
    } catch (e) { setError(errorText(e)); }
  }, [token]);
  useEffect(() => { void load(); const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 6000); return () => clearInterval(t); }, [load]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const save = useCallback(async (text: string, at: number, submit = false) => {
    setState('saving');
    try { const r = await saveWork(token, at, text, submit); dirty.current = false; setSavedAt(r.updated_at); setSubmitted(r.submitted); setState('saved'); if (submit) { setCheer(true); setTimeout(() => setCheer(false), 2600); void load(); } }
    catch (e) { setState('error'); const msg = errorText(e); setError(msg); if (/NOT_JOINED/.test(String((e as { message?: string })?.message))) setLost(true); }
  }, [token, load]);
  function edit(text: string) {
    setDraft(text); dirty.current = true; setState('dirty');
    if (timer.current) clearTimeout(timer.current);
    const at = lesson; timer.current = setTimeout(() => void save(text, at), 1500);
  }
  async function hand(on: boolean) {
    try { await raiseHand(token, on, helpNote); setHelpOpen(false); setHelpNote(''); void load(); } catch (e) { setError(errorText(e)); }
  }

  if (lost) return <section className="jc-card jc-narrow"><h1>Em cần vào lớp lại</h1><p className="jc-muted">Phiên vào lớp trên máy này đã kết thúc: có thể em vừa vào lớp trên máy khác, hoặc thầy cô đã xoá tên.</p><a className="jc-btn" href={`/classroom/join?code=${code}`} onClick={onLeave}>Vào lớp lại</a></section>;
  if (!me) return <section className="jc-card jc-narrow"><p className="jc-muted">{error || 'Đang mở lớp…'}</p></section>;

  const info = catalog.courses[me.course]?.[me.lesson - 1], plat = platforms.find(p => p.id === me.platform)!;
  const mine = me.work.find(w => w.lesson === me.lesson), past = me.work.filter(w => w.lesson !== me.lesson).sort((a, b) => b.lesson - a.lesson);
  const left = me.timer_end ? Math.round((Date.parse(me.timer_end) - now) / 1000) : null;
  const status = state === 'saving' ? 'Đang lưu…' : state === 'dirty' ? 'Đang gõ…' : state === 'error' ? 'Chưa lưu được' : submitted ? '✓ Đã nộp' : savedAt ? `Đã lưu nháp ${new Date(savedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : 'Chưa có code';
  const steps = [
    { done: true, label: 'Xem bài', href: `/online?course=${me.course}&lesson=${me.lesson}`, icon: '📘', note: 'Nội dung và câu lệnh' },
    { done: !!mine, label: 'Lập trình', href: '/blocky', icon: '🧩', note: plat.editor },
    { done: !!mine, label: 'Chạy thử', href: info ? `/robolab?mission=${missionId(info.field)}` : '/robolab', icon: '🤖', note: 'Sân 3D có vật lý' },
    { done: submitted, label: 'Nộp bài', href: '#code', icon: '📤', note: 'Dán code rồi bấm Nộp' },
  ];

  return <div className="jc-space">
    {me.notice && <div className="jc-notice" role="status"><span aria-hidden="true">📣</span><p><b>Thầy cô nhắn:</b> {me.notice}</p></div>}
    {left !== null && left > -30 && <div className={'jc-timer' + (left <= 0 ? ' is-up' : left < 60 ? ' is-low' : '')} role="timer">{left > 0 ? <>⏱ Còn <b>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</b></> : <b>Hết giờ! Dừng tay và lưu bài nhé.</b>}</div>}

    <section className="jc-hero">
      <Avatar name={me.student} size={64} />
      <div>
        <p className="jc-k">{me.name} · {plat.name} · Mã {formatCode(me.code)}</p>
        <h1>Chào {me.student.split(/\s+/).at(-1)}! 👋</h1>
        <p className="jc-lesson">Buổi {me.lesson}: <b>{lessonTitle(me.course, me.lesson)}</b></p>
      </div>
      <button className="jc-link jc-leave" onClick={() => { if (confirm('Rời lớp trên máy này? Code đã lưu vẫn còn, em vào lại bằng mã lớp.')) onLeave(); }}>Rời lớp</button>
    </section>
    {!me.open && <p className="jc-warn">Lớp đang đóng: em xem được bài nhưng chưa lưu code mới.</p>}

    <ol className="jc-steps">{steps.map((s, i) => <li key={s.label}><a href={s.href} target={s.href.startsWith('#') ? undefined : '_blank'} rel="noopener" className={s.done ? 'is-done' : ''}>
      <span className="jc-step-n">{s.done && i > 0 ? '✓' : i + 1}</span><span className="jc-step-i" aria-hidden="true">{s.icon}</span><b>{s.label}</b><small>{s.note}</small></a></li>)}</ol>

    <div className="jc-grid">
      <section className="jc-card">
        <h2>🎯 Mục tiêu buổi này</h2>
        {info ? <ul className="jc-goals">{lines(info.goal).map(g => <li key={g}>{g}</li>)}</ul> : <p className="jc-muted">Thầy cô sẽ hướng dẫn trên lớp.</p>}
        {mine && (mine.stars > 0 || mine.feedback) && <div className="jc-feedback">
          <h2>💬 Thầy cô nhận xét</h2>
          {mine.stars > 0 && <p className="jc-stars" aria-label={`${mine.stars} trên 3 sao`}>{'★'.repeat(mine.stars)}<span>{'★'.repeat(3 - mine.stars)}</span></p>}
          {mine.feedback && <p>{mine.feedback}</p>}
        </div>}
        {past.length > 0 && <details className="jc-past"><summary>Bài các buổi trước ({past.length})</summary>{past.map(w => <div key={w.lesson}>
          <b>Buổi {w.lesson}: {lessonTitle(me.course, w.lesson)}</b> {w.submitted && <span className="jc-pill">Đã nộp</span>} {w.stars > 0 && <span className="jc-stars-sm">{'★'.repeat(w.stars)}</span>}
          {w.feedback && <p className="jc-muted">💬 {w.feedback}</p>}<pre>{w.code}</pre></div>)}</details>}
      </section>

      <section className="jc-card jc-editor" id="code">
        <div className="jc-editor-head"><h2>💻 Code của em</h2><span className={'jc-state is-' + (submitted && state === 'saved' ? 'done' : state)}>{status}</span></div>
        <p className="jc-muted">Viết code {plat.python}, hoặc chép chương trình khối từ RoboCode rồi dán vào đây. Code tự lưu nháp; xong thì bấm <b>Nộp bài</b>.</p>
        <textarea value={draft} onChange={e => edit(e.target.value)} spellCheck={false} disabled={!me.open} maxLength={20000} aria-label={`Code buổi ${me.lesson}`}
          placeholder={`# Buổi ${me.lesson}: ${lessonTitle(me.course, me.lesson)}\n${plat.commands.slice(1, 4).map(c => c.python).join('\n')}`} />
        <div className="jc-editor-foot">
          {state === 'error' && <span className="jc-error">{error}</span>}
          <button className="jc-btn jc-btn-lg" disabled={!me.open || !draft.trim() || state === 'saving' || (submitted && state === 'saved')} onClick={() => { if (timer.current) clearTimeout(timer.current); void save(draft, lesson, true); }}>{submitted && state === 'saved' ? '✓ Đã nộp' : submitted ? 'Nộp lại' : '📤 Nộp bài'}</button>
        </div>
      </section>
    </div>

    <div className="jc-hand">
      {me.help ? <button className="jc-hand-btn is-up" onClick={() => void hand(false)}>🙋 Đang chờ thầy cô… <small>Bấm để hạ tay</small></button>
        : helpOpen ? <div className="jc-hand-box"><label htmlFor="jc-help">Em cần giúp gì?</label><input id="jc-help" value={helpNote} maxLength={200} onChange={e => setHelpNote(e.target.value)} placeholder="Ví dụ: robot không rẽ được" autoFocus />
          <div><button className="jc-btn" onClick={() => void hand(true)}>Gửi</button><button className="jc-link" onClick={() => setHelpOpen(false)}>Huỷ</button></div></div>
        : <button className="jc-hand-btn" onClick={() => setHelpOpen(true)}>🙋 Cần giúp đỡ</button>}
    </div>
    {cheer && <div className="jc-cheer" aria-live="polite">🎉 Nộp bài thành công!</div>}
  </div>;
}
