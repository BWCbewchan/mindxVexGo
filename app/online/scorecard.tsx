'use client';
import { useEffect, useRef, useState } from 'react';
import { type Board, type Run, type Sheet, isBonus, isHome, runTotal, ranking, compareSheets } from './model';

const ROUND = 120;
const blankRun = (n: number): Run => ({ points: Array(n).fill(0), seconds: ROUND, touched: false });
const mmss = (s: number) => { const v = Math.max(0, Math.ceil(s)); return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`; };

export default function Scorecard({ board, field, sheets, onSave, onRemove }: {
  board: Board; field: number; sheets: Sheet[];
  onSave: (sheet: Sheet) => void; onRemove: (id: string) => void;
}) {
  const [team, setTeam] = useState('');
  const [runs, setRuns] = useState<Run[]>(() => [0, 1, 2].map(() => blankRun(board.groups.length)));
  const [active, setActive] = useState(0);
  const [left, setLeft] = useState(ROUND);
  const [running, setRunning] = useState(false);
  const [saved, setSaved] = useState('');
  const deadline = useRef(0);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const v = Math.max(0, (deadline.current - performance.now()) / 1000);
      setLeft(v);
      if (v === 0) { setRunning(false); setRuns(rs => rs.map((r, i) => (i === active ? { ...r, seconds: ROUND } : r))); }
    };
    const id = setInterval(tick, 100); tick();
    return () => clearInterval(id);
  }, [running, active]);

  const run = runs[active];
  const update = (patch: Partial<Run>) => setRuns(rs => rs.map((r, i) => (i === active ? { ...r, ...patch } : r)));
  const setPoint = (gi: number, value: number) => update({ points: run.points.map((p, i) => (i === gi ? Math.min(board.groups[gi].max, Math.max(0, value)) : p)) });
  const start = () => { deadline.current = performance.now() + left * 1000; setRunning(true); };
  const stop = () => { setRunning(false); update({ seconds: Math.round((ROUND - left) * 10) / 10 }); };
  const reset = () => { setRunning(false); setLeft(ROUND); };
  const pick = (i: number) => { if (running) return; setActive(i); setLeft(ROUND); };
  const missions = board.groups.reduce((s, g, i) => (isHome(g) || isBonus(g) ? s : s + run.points[i]), 0);
  const sheet: Sheet = { id: '', field, team: team.trim() || 'Đội chưa đặt tên', date: '', runs };
  const rank = ranking(board, sheet);
  const max = board.groups.reduce((s, g) => s + g.max, 0);

  const save = () => {
    onSave({ ...sheet, id: crypto.randomUUID(), date: new Date().toISOString() });
    setSaved('Đã lưu phiếu trận của ' + sheet.team + '.');
    setRuns([0, 1, 2].map(() => blankRun(board.groups.length))); setActive(0); reset(); setTeam('');
  };
  const board_sheets = sheets.filter(s => s.field === field).sort((a, b) => compareSheets(board, a, b));
  const exportCsv = () => {
    const head = ['Hạng', 'Đội', 'Ngày', ...[1, 2, 3].map(n => `Lượt ${n}`), 'Lượt cao nhất', 'Lượt cao nhì', 'Thời gian lượt cao nhất (s)'];
    const rows = board_sheets.map((s, i) => { const r = ranking(board, s); return [i + 1, s.team, new Date(s.date).toLocaleString('vi-VN'), ...s.runs.map(x => runTotal(board, x)), r.best, r.second, r.bestSeconds]; });
    const csv = '﻿' + [head, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `Bang-xep-hang-${board.name}.csv`; a.click(); URL.revokeObjectURL(a.href);
  };

  return <div className="ol-score">
    <div className="ol-score-main">
      <div className="ol-score-head">
        <label className="ol-field-label">Tên đội / học viên
          <input value={team} maxLength={60} onChange={e => setTeam(e.target.value)} placeholder="VD: Đội Rùa Biển" />
        </label>
        <div className="ol-runs" role="tablist" aria-label="Lượt thi">
          {runs.map((r, i) => <button key={i} role="tab" aria-selected={i === active} disabled={running && i !== active} onClick={() => pick(i)}>
            <span>Lượt {i + 1}</span><b>{runTotal(board, r)}</b>
          </button>)}
        </div>
      </div>

      <div className={'ol-timer' + (running ? ' is-running' : '') + (left <= 15 && running ? ' is-ending' : '')}>
        <strong role="timer" aria-live="off">{mmss(left)}</strong>
        <div className="ol-timer-bar"><i style={{ width: `${(left / ROUND) * 100}%` }} /></div>
        <div className="ol-timer-actions">
          {!running ? <button className="ol-btn ol-btn-dark" onClick={start} disabled={left === 0}>{left === ROUND ? 'Bắt đầu lượt' : 'Tiếp tục'}</button>
            : <button className="ol-btn ol-btn-dark" onClick={stop}>Dừng · ghi thời gian</button>}
          <button className="ol-btn ol-btn-line" onClick={reset} disabled={running}>Đặt lại 2:00</button>
        </div>
        <p className="ol-hint">Thời gian lượt: <b>{run.seconds >= ROUND ? 'hết 2:00' : run.seconds + ' giây'}</b>. Dùng để phân hạng khi bằng điểm.</p>
      </div>

      <ol className="ol-groups">
        {board.groups.map((g, i) => {
          const home = isHome(g), bonus = isBonus(g);
          const off = (home && missions === 0) || (bonus && run.touched);
          return <li key={g.label} className={off ? 'is-off' : ''}>
            <div className="ol-group-text">
              <strong>{g.label}<small>tối đa {g.max}</small></strong>
              <p>{g.detail}</p>
              {home && missions === 0 && run.points[i] > 0 && <em>Chưa tính: đội cần có điểm ở một nhiệm vụ khác.</em>}
              {bonus && run.touched && <em>Không tính thưởng vì đã chạm robot.</em>}
            </div>
            {bonus ? <button className={'ol-toggle' + (run.points[i] ? ' on' : '')} aria-pressed={!!run.points[i]} onClick={() => setPoint(i, run.points[i] ? 0 : g.max)}>{run.points[i] ? `+${g.max}` : '0'}</button>
              : <div className="ol-stepper">
                <button aria-label={`Bớt 5 điểm ${g.label}`} onClick={() => setPoint(i, run.points[i] - 5)}>−</button>
                <input aria-label={`Điểm ${g.label}`} inputMode="numeric" value={run.points[i]} onChange={e => setPoint(i, Number(e.target.value.replace(/\D/g, '')) || 0)} />
                <button aria-label={`Thêm 5 điểm ${g.label}`} onClick={() => setPoint(i, run.points[i] + 5)}>+</button>
              </div>}
          </li>;
        })}
      </ol>
      <label className="ol-check"><input type="checkbox" checked={run.touched} onChange={e => update({ touched: e.target.checked })} /> Đội đã chạm vào robot trong lượt này</label>
    </div>

    <aside className="ol-score-side">
      <div className="ol-total">
        <span>Lượt {active + 1}</span><strong>{runTotal(board, run)}<small>/{max}</small></strong>
      </div>
      <dl className="ol-rank">
        <div><dt>Điểm xếp hạng (lượt cao nhất)</dt><dd>{rank.best}</dd></div>
        <div><dt>Lượt cao nhì</dt><dd>{rank.second}</dd></div>
        <div><dt>Thời gian lượt cao nhất</dt><dd>{rank.bestSeconds >= ROUND ? '2:00' : rank.bestSeconds + 's'}</dd></div>
      </dl>
      <button className="ol-btn ol-btn-lime ol-wide" onClick={save} disabled={running}>Lưu phiếu trận</button>
      {saved && <p className="ol-toast" role="status">{saved}</p>}
      <div className="ol-board">
        <div className="ol-board-head"><strong>Bảng xếp hạng</strong>{board_sheets.length > 0 && <button className="ol-link" onClick={exportCsv}>Xuất CSV</button>}</div>
        {board_sheets.length === 0 ? <p className="ol-muted">Chưa có phiếu nào cho sa bàn này. Chấm 3 lượt rồi lưu để xếp hạng.</p>
          : <ol>{board_sheets.map((s, i) => { const r = ranking(board, s); return <li key={s.id}>
            <span className="ol-place">{i + 1}</span>
            <span className="ol-team">{s.team}<small>{s.runs.map(x => runTotal(board, x)).join(' · ')}</small></span>
            <b>{r.best}</b>
            <button className="ol-x" aria-label={`Xóa phiếu ${s.team}`} onClick={() => onRemove(s.id)}>×</button>
          </li>; })}</ol>}
      </div>
    </aside>
  </div>;
}
