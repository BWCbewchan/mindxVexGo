'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { basicDecks, type Deck } from '../slides/basic';
import { ScratchProgram } from '../slides/scratch';
import { platforms, loadPlatform, type PlatformId } from '../model';
import './present.css';

const PHASES = [
  { name: 'Khởi động', color: '#C5F56A', slides: [0, 1, 2] },
  { name: 'Khám phá', color: '#9ED8EC', slides: [3, 4] },
  { name: 'Nâng cao', color: '#FFC98A', slides: [5, 6] },
  { name: 'Tổng kết', color: '#F7B6C2', slides: [7, 8, 9] },
];
const TOTAL = 10;
const phaseOf = (i: number) => PHASES.find(p => p.slides.includes(i))!;

export default function Present() {
  const [lesson, setLesson] = useState(0);
  const [slide, setSlide] = useState(0);
  const [panel, setPanel] = useState<{ timer: boolean; code: boolean; field: boolean }>({ timer: false, code: false, field: false });
  const [platform, setPlatform] = useState<PlatformId>('vexgo');
  const [ready, setReady] = useState(false);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const n = Number(q.get('lesson')), k = Number(q.get('slide'));
    if (Number.isInteger(n) && n >= 1 && n <= basicDecks.length) setLesson(n - 1);
    if (Number.isInteger(k) && k >= 0 && k < TOTAL) setSlide(k);
    const saved = loadPlatform(); if (saved) setPlatform(saved);
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    history.replaceState(null, '', `/online/present?course=Basic&lesson=${lesson + 1}&slide=${slide}`);
    if (slide === 3 || slide === 5) setPanel(p => ({ ...p, timer: true }));
  }, [lesson, slide, ready]);

  const go = useCallback((d: number) => setSlide(s => Math.min(TOTAL - 1, Math.max(0, s + d))), []);
  const fullscreen = () => { if (document.fullscreenElement) document.exitFullscreen(); else stage.current?.requestFullscreen?.(); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); go(1); }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(-1); }
      if (e.key === 'f' || e.key === 'F') fullscreen();
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [go]);

  const deck = basicDecks[lesson];
  const plat = platforms.find(p => p.id === platform)!;
  const phase = phaseOf(slide);
  const minutes = slide === 5 ? deck.challengeMinutes : deck.buildMinutes;
  const back = `/online?course=Basic&lesson=${lesson + 1}`;

  return <div className="pr" ref={stage} style={{ ['--phase' as string]: phase.color }}>
    <nav className="pr-progress" aria-label="Tiến độ bài trình chiếu">
      {PHASES.map(p => <div key={p.name} className="pr-phase" style={{ ['--c' as string]: p.color, flex: p.slides.length }}>
        <span>{p.name}</span>
        <div>{p.slides.map(i => <button key={i} className={(i === slide ? 'is-on ' : '') + (i < slide ? 'is-past' : '')} onClick={() => setSlide(i)} aria-label={`Slide ${i}`} aria-current={i === slide ? 'step' : undefined}>{i === slide ? i : ''}</button>)}</div>
      </div>)}
    </nav>

    <main className={'pr-stage' + (panel.timer || panel.code || panel.field ? ' has-panels' : '')} aria-live="polite">
      <Slide deck={deck} index={slide} lesson={lesson} platform={platform} />
      <aside className="pr-panels">
        {panel.timer && <Timer key={`${lesson}-${slide}`} minutes={minutes} onClose={() => setPanel(p => ({ ...p, timer: false }))} />}
        {panel.code && <div className="pr-panel pr-code">
          <header><b>Câu lệnh · {plat.name}</b><button onClick={() => setPanel(p => ({ ...p, code: false }))} aria-label="Ẩn câu lệnh">×</button></header>
          <ul>{plat.commands.map(c => <li key={c.concept}><span>{c.concept}</span><code style={{ background: plat.color }}>{c.block}</code></li>)}</ul>
        </div>}
        {panel.field && <div className="pr-panel pr-field">
          <header><b>Sân luyện</b><button onClick={() => setPanel(p => ({ ...p, field: false }))} aria-label="Ẩn sân luyện">×</button></header>
          <img src={deck.image} alt="Sân luyện của buổi" />
          <a href={deck.practice} target="_blank" rel="noreferrer">Mở sân 3D ↗</a>
        </div>}
      </aside>
    </main>

    <footer className="pr-bar">
      <a href={back} className="pr-tool">✕ Đóng</a>
      <span className="pr-title">Basic · Buổi {lesson + 1}: {deck.title}</span>
      <div className="pr-tools">
        <button className={'pr-tool' + (panel.timer ? ' on' : '')} onClick={() => setPanel(p => ({ ...p, timer: !p.timer }))}>⏱ Đồng hồ</button>
        <button className={'pr-tool' + (panel.code ? ' on' : '')} onClick={() => setPanel(p => ({ ...p, code: !p.code }))}>{'{ }'} Câu lệnh</button>
        <button className={'pr-tool' + (panel.field ? ' on' : '')} onClick={() => setPanel(p => ({ ...p, field: !p.field }))}>▦ Sân luyện</button>
        <button className="pr-tool" onClick={fullscreen}>⤢ Toàn màn hình</button>
        <div className="pr-pager">
          <button onClick={() => go(-1)} disabled={slide === 0} aria-label="Slide trước">←</button>
          <span>{String(slide).padStart(2, '0')} / {TOTAL - 1}</span>
          <button onClick={() => go(1)} disabled={slide === TOTAL - 1} aria-label="Slide sau">→</button>
        </div>
      </div>
    </footer>
  </div>;
}

function Slide({ deck, index, lesson, platform }: { deck: Deck; index: number; lesson: number; platform: PlatformId }) {
  const next = basicDecks[lesson + 1];
  switch (index) {
    case 0: return <div className="pr-split">
      <div className="pr-left pr-cover"><img src="/mindx-logo-color-mark.png" alt="mindX" className="pr-logo" /><p className="pr-kicker">ROBOTICS ONLINE · BASIC · BUỔI {lesson + 1}</p><h1>{deck.title}</h1><p className="pr-lead">{deck.objective}</p></div>
      <div className="pr-card"><ul className="pr-stars">{deck.canDo.map(t => <li key={t}>{t}</li>)}</ul></div>
    </div>;
    case 1: return <div className="pr-split">
      <div className="pr-left"><p className="pr-kicker">{deck.title}</p><h2 className="pr-big">{deck.question}</h2></div>
      <div className="pr-card pr-img"><img src={deck.image} alt="" /></div>
    </div>;
    case 2: return <div className="pr-split">
      <div className="pr-card pr-text"><p className="pr-kicker">Tình huống</p><p className="pr-xl">{deck.scenario}</p></div>
      <div className="pr-photo"><img src={deck.image} alt="" /></div>
    </div>;
    case 3: return <div className="pr-split">
      <div className="pr-card pr-text"><p className="pr-kicker">Thực hành</p><ol className="pr-steps">{deck.steps.map(t => <li key={t}>{t}</li>)}</ol></div>
      <div className="pr-right"><p className="pr-kicker">Chương trình gợi ý · {platforms.find(p => p.id === platform)!.editor}</p><ScratchProgram program={platform !== 'lego' && deck.programVex ? deck.programVex : deck.program} platform={platform} /><p className="pr-note">{platform === 'lego' ? 'Khối lệnh kiểu SPIKE (word blocks); kiểm tra lại tên cổng cảm biến trên robot thật.' : deck.programVex ? 'Robot VEX trong RoboCode có một cảm biến màu: chương trình dùng bản một cảm biến. Chữ khối giống hệt RoboCode.' : 'Chữ khối giống hệt RoboCode (/blocky) – nơi học viên lập trình.'}</p></div>
    </div>;
    case 4: return <div className="pr-split">
      <div className="pr-left"><p className="pr-kicker">Cùng thảo luận</p><ul className="pr-questions">{deck.discuss.map(t => <li key={t}>{t}</li>)}</ul></div>
      <div className="pr-card pr-doodle" aria-hidden="true"><Doodle kind="talk" /></div>
    </div>;
    case 5: return <div className="pr-split">
      <div className="pr-card pr-text"><p className="pr-kicker">Thử thách nâng cao</p><p className="pr-xl">{deck.challenge}</p></div>
      <div className="pr-photo"><img src={deck.image} alt="" /></div>
    </div>;
    case 6: return <div className="pr-split">
      <div className="pr-left"><p className="pr-kicker">Chia sẻ</p><h2 className="pr-big">{deck.share}</h2></div>
      <div className="pr-card pr-doodle" aria-hidden="true"><Doodle kind="share" /></div>
    </div>;
    case 7: return <div className="pr-concept">
      <span className="pr-term">{deck.concept.term}</span><h2>{deck.concept.text}</h2>
    </div>;
    case 8: return <div className="pr-split">
      <div className="pr-left"><p className="pr-kicker">Nhìn lại</p><h2 className="pr-big">{deck.reflect}</h2></div>
      <div className="pr-card pr-doodle" aria-hidden="true"><Doodle kind="pencil" /></div>
    </div>;
    default: return <div className="pr-split">
      <div className="pr-left"><p className="pr-kicker">Trước khi rời lớp</p><h2 className="pr-big">Nộp minh chứng: {deck.evidence}</h2><p className="pr-lead">Đánh dấu các mục tiêu đã đạt trong thẻ Bài học.</p></div>
      <div className="pr-card pr-text">{next ? <><p className="pr-kicker">Buổi tiếp theo</p><p className="pr-xl"><b>{next.title}</b></p><p className="pr-lead">{next.question}</p></> : <><p className="pr-kicker">Hoàn thành khóa Basic</p><p className="pr-xl">Sẵn sàng cho Advanced hoặc Intensive!</p></>}</div>
    </div>;
  }
}

function Doodle({ kind }: { kind: 'talk' | 'share' | 'pencil' }) {
  if (kind === 'talk') return <svg viewBox="0 0 200 160"><path d="M20 30h110a12 12 0 0 1 12 12v40a12 12 0 0 1-12 12H60l-22 20v-20H20A12 12 0 0 1 8 82V42a12 12 0 0 1 12-12z" fill="#fff" stroke="#102B2B" strokeWidth="3" /><path d="M150 60h30a10 10 0 0 1 10 10v34a10 10 0 0 1-10 10h-8v16l-18-16h-24a10 10 0 0 1-10-10v-6" fill="#C5F56A" stroke="#102B2B" strokeWidth="3" /><circle cx="50" cy="62" r="5" /><circle cx="75" cy="62" r="5" /><circle cx="100" cy="62" r="5" /></svg>;
  if (kind === 'share') return <svg viewBox="0 0 200 160"><rect x="40" y="30" width="120" height="80" rx="10" fill="#fff" stroke="#102B2B" strokeWidth="3" /><path d="M60 92l25-28 20 18 18-22 20 32" fill="none" stroke="#1F6B5E" strokeWidth="4" strokeLinejoin="round" /><path d="M100 110v24M76 134h48" stroke="#102B2B" strokeWidth="3" /></svg>;
  return <svg viewBox="0 0 200 160"><path d="M20 120l20-12 14 10 18-20 14 14 18-14 12 10" fill="none" stroke="#102B2B" strokeWidth="3" /><circle cx="96" cy="96" r="18" fill="none" stroke="#102B2B" strokeWidth="3" /><g transform="rotate(-50 150 80)"><rect x="130" y="30" width="22" height="90" rx="4" fill="#FFC56B" stroke="#102B2B" strokeWidth="3" /><rect x="130" y="22" width="22" height="16" rx="3" fill="#1F9E8F" stroke="#102B2B" strokeWidth="3" /><path d="M130 120l11 22 11-22z" fill="#F7E3C0" stroke="#102B2B" strokeWidth="3" /></g></svg>;
}

function Timer({ minutes, onClose }: { minutes: number; onClose: () => void }) {
  const [total, setTotal] = useState(minutes * 60);
  const [left, setLeft] = useState(minutes * 60);
  const [run, setRun] = useState(false);
  const end = useRef(0);
  useEffect(() => {
    if (!run) return;
    end.current = Date.now() + left * 1000;
    const id = setInterval(() => { const v = Math.max(0, Math.round((end.current - Date.now()) / 1000)); setLeft(v); if (!v) setRun(false); }, 250);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);
  const adjust = (d: number) => { if (run) return; const v = Math.max(60, total + d * 60); setTotal(v); setLeft(v); };
  return <div className={'pr-panel pr-timer' + (left === 0 ? ' done' : '')}>
    <header><b>Đồng hồ</b><button onClick={onClose} aria-label="Ẩn đồng hồ">×</button></header>
    <strong role="timer">{String(Math.floor(left / 60)).padStart(2, '0')} : {String(left % 60).padStart(2, '0')}</strong>
    <div className="pr-timer-row">
      <button onClick={() => adjust(-1)} disabled={run}>− 1 phút</button>
      <button className="pr-play" onClick={() => setRun(r => !r)} aria-label={run ? 'Tạm dừng' : 'Bắt đầu'}>{run ? '❚❚' : '▶'}</button>
      <button onClick={() => adjust(1)} disabled={run}>+ 1 phút</button>
      <button onClick={() => { setRun(false); setLeft(total); }} aria-label="Đặt lại">↺</button>
    </div>
  </div>;
}
