import type { GameMessage } from '../sim/types';
import { DAYS } from '../sim/types';
import type { Ctx } from './GameScreen';
import { Icon, Stars, clock, money, moneyK } from './common';
import { activeMembers, resolveDilemma } from '../sim/progress';
import { gymCapacity } from '../sim/daily';
import { audio } from '../audio/audio';

export type PanelId = 'finance' | 'staff' | 'people' | 'research' | 'contracts' | 'routes' | 'rep' | 'programme' | 'goals' | 'messages' | 'settings' | 'save';

export function TopBar({ ctx }: { ctx: Ctx }) {
  const { sim } = ctx;
  const st = sim.st;
  const members = activeMembers(st);
  const guests = sim.agents.filter((a) => a.kind === 'customer').length;
  const cap = Math.round(gymCapacity(sim));
  const speeds = [1, 3, 8, 20];
  const open = st.minute >= 7 * 60 && st.minute < 22 * 60 + 30;
  return (
    <div className="topbar">
      <div className="seg" style={{ cursor: 'pointer' }} onClick={() => ctx.openPanel('finance')} title="Open finances">
        <span className="lbl">Cash</span>
        <span className={`val ${st.money < 0 ? 'bad' : ''}`}>{st.sandbox?.infiniteMoney || st.cheatMoney ? '∞' : moneyK(st.money)}</span>
      </div>
      <div className="seg">
        <span className="lbl">{DAYS[st.day % 7]} · Day {st.day + 1}</span>
        <span className="val">{clock(st.minute)} <span className={`tag ${open ? 'good' : ''}`} style={{ verticalAlign: 2 }}>{open ? 'Open' : 'Closed'}</span></span>
      </div>
      <div className="seg" style={{ cursor: 'pointer' }} onClick={() => ctx.openPanel('people')}>
        <span className="lbl">Members</span><span className="val">{members}</span>
      </div>
      <div className="seg" title={`${guests} climbers inside; comfortable capacity ${cap}`}>
        <span className="lbl">In gym</span><span className={`val ${guests > cap ? 'warn' : ''}`}>{guests}<span className="dim" style={{ fontSize: 12 }}> / {cap}</span></span>
      </div>
      <div className="seg" style={{ cursor: 'pointer' }} onClick={() => ctx.openPanel('rep')}>
        <span className="lbl">Reputation</span><span className="val"><Stars v={st.reputation} size={15} /></span>
      </div>
      <div className="speed">
        <button className={sim.paused ? 'on' : ''} onClick={() => { sim.paused = !sim.paused; audio.play('click'); }} title="Pause (Space)"><svg viewBox="0 0 24 24" width="14" height="14"><path d="M8 5v14M16 5v14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg></button>
        {speeds.map((s, i) => <button key={s} className={!sim.paused && sim.speed === s ? 'on' : ''} onClick={() => { sim.paused = false; sim.speed = s; audio.play('click'); }} title={`Speed ${s}× (${i + 1})`}>{'▶'.repeat(Math.min(3, i + 1))}{i === 3 ? '+' : ''}</button>)}
      </div>
    </div>
  );
}

export function Toolbar({ ctx, drawer, setDrawer }: { ctx: Ctx; drawer: string | null; setDrawer: (d: 'build' | 'walls' | 'zones' | null) => void }) {
  const t = ctx.tool.kind;
  const b = (id: string, label: string, on: boolean, fn: () => void, title: string) => (
    <button className={on ? 'on' : ''} onClick={() => { audio.play('click'); fn(); }} title={title}><Icon name={id} /><span>{label}</span></button>
  );
  return (
    <div className="toolbar">
      {b('select', 'Select', t === 'select' && !drawer, () => { setDrawer(null); ctx.setTool({ kind: 'select' }); }, 'Select & inspect (Esc)')}
      <div className="sep" />
      {b('wall', 'Walls', drawer === 'walls', () => setDrawer(drawer === 'walls' ? null : 'walls'), 'Build climbing walls')}
      {b('build', 'Build', drawer === 'build', () => setDrawer(drawer === 'build' ? null : 'build'), 'Facilities & furniture')}
      {b('zone', 'Rooms', drawer === 'zones', () => setDrawer(drawer === 'zones' ? null : 'zones'), 'Paint zones, partitions, doors')}
      {b('expand', 'Expand', t === 'expand', () => { setDrawer(null); ctx.setTool(t === 'expand' ? { kind: 'select' } : { kind: 'expand' }); }, 'Buy neighbouring plots')}
      <div className="sep" />
      {b('remove', 'Remove', t === 'remove', () => { setDrawer(null); ctx.setTool(t === 'remove' ? { kind: 'select' } : { kind: 'remove' }); }, 'Demolish (40% refund)')}
    </div>
  );
}

export function MenuBar({ ctx, panel, setPanel }: { ctx: Ctx; panel: PanelId | null; setPanel: (p: PanelId | null) => void }) {
  const st = ctx.sim.st;
  const unread = st.messages.some((m) => !m.read);
  const offers = st.contracts.some((c) => c.status === 'offer');
  const items: [PanelId, string, string, boolean?][] = [
    ['finance', 'finance', 'Finance'], ['staff', 'staff', 'Staff'], ['people', 'people', 'Climbers'], ['routes', 'routes', 'Routes'],
    ['programme', 'programme', 'Programme'], ['research', 'research', 'Research', !st.research.active], ['contracts', 'contracts', 'Contracts', offers],
    ['rep', 'rep', 'Reputation'], ['goals', 'goals', 'Goals'], ['messages', 'messages', '', unread], ['save', 'save', ''], ['settings', 'settings', ''],
  ];
  return (
    <div className="menubar">
      {items.map(([id, icon, label, dot]) => (
        <button key={id} className={panel === id ? 'on' : ''} onClick={() => { audio.play('click'); setPanel(panel === id ? null : id); }} title={label || id[0].toUpperCase() + id.slice(1)}>
          <Icon name={icon} />{label && <span>{label}</span>}{dot && <span className="dot" />}
        </button>
      ))}
    </div>
  );
}

const KIND_ICON: Record<string, string> = { good: '✓', bad: '✕', warn: '!', milestone: '★', info: 'i' };
export function Toasts({ toasts, dismiss, ctx }: { toasts: (GameMessage & { t: number })[]; dismiss: (id: number) => void; ctx: Ctx }) {
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} onClick={() => { if (t.focus) ctx.view.cam.focus(t.focus.x, t.focus.z); dismiss(t.id); }}>
          <div className="t"><span className="dim">{KIND_ICON[t.kind]}</span>{t.title}</div>
          {t.body && <div className="b">{t.body}</div>}
        </div>
      ))}
    </div>
  );
}

export function DilemmaModal({ ctx }: { ctx: Ctx }) {
  const d = ctx.sim.st.dilemmas[0];
  if (!d) return null;
  return (
    <div className="modal-bg" style={{ background: 'rgba(0,0,0,.3)' }}>
      <div className="modal">
        <div className="row"><span className="tag warn">Decision</span><span className="spacer" /><span className="dim">Respond within {Math.max(0, d.expires - ctx.sim.st.day)} days</span></div>
        <h2>{d.title}</h2>
        <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>{d.body}</p>
        <div className="col">
          {d.options.map((o, i) => (
            <button key={i} className="opt" onClick={() => { resolveDilemma(ctx.sim, d.id, i); audio.play('click'); }}>
              <b>{o.label}</b><div className="d">{o.detail}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ToolHint({ ctx }: { ctx: Ctx }) {
  const t = ctx.tool;
  if (t.kind === 'select') return null;
  const k = (s: string) => <kbd>{s}</kbd>;
  let body;
  switch (t.kind) {
    case 'object': body = <>Click to place · {k('R')} rotate · {k('Esc')} done</>; break;
    case 'wall': body = <>Click to build · {k('R')} rotate · {k('[')}{k(']')} width <b>{t.width} m</b> · {k('Esc')} cancel</>; break;
    case 'move': body = <>Click to drop · {k('R')} rotate · {k('Esc')} cancel</>; break;
    case 'zone': body = <>Drag to paint <b>{t.zone === 'none' ? 'eraser' : t.zone}</b> · {k('Esc')} done</>; break;
    case 'partition': body = <>Click a grid edge to place a <b>{t.mode}</b> · {k('Esc')} done</>; break;
    case 'expand': body = <>Click a highlighted plot next to your building · {k('Esc')} done</>; break;
    case 'remove': body = <>Click to demolish · refunds 40% · {k('Esc')} done</>; break;
  }
  return <div className="toolhint">{body}</div>;
}

/** On-screen camera controls: rotate, tilt, zoom, recentre. */
export function CameraPad({ ctx }: { ctx: Ctx }) {
  const cam = ctx.view.cam;
  const deg = ((-(cam.alpha - Math.PI / 2) * 180) / Math.PI) % 360;
  const b = (label: string, title: string, fn: () => void) => <button title={title} onClick={() => { fn(); audio.play('click'); }}>{label}</button>;
  return (
    <div className="campad">
      {b('↺', 'Rotate left (Q)', () => cam.turn(1))}
      <button className="compass" title="Reset view" onClick={() => { cam.alpha = Math.round(cam.alpha / (Math.PI / 2)) * (Math.PI / 2) + Math.PI / 4; cam.beta = 0.9; }}>
        <svg viewBox="0 0 24 24" style={{ transform: `rotate(${deg}deg)` }}><path d="M12 3l3 9h-6z" fill="var(--accent)" /><path d="M12 21l-3-9h6z" fill="currentColor" opacity=".5" /></svg>
      </button>
      {b('↻', 'Rotate right (E)', () => cam.turn(-1))}
      <span className="sep" />
      {b('⤒', 'Tilt up', () => cam.tilt(-1))}
      {b('⤓', 'Tilt down', () => cam.tilt(1))}
      <span className="sep" />
      {b('+', 'Zoom in', () => cam.zoomBy(0.75))}
      {b('−', 'Zoom out', () => cam.zoomBy(1.33))}
    </div>
  );
}
