import { useState } from 'react';
import { BLUEPRINTS, BLUEPRINT_GROUPS, type Blueprint } from '../content/blueprints';
import { myBlueprints, saveBlueprints } from '../sim/planning';
import { OBJ_BY_ID, ZONE_BY_ID } from '../content/objects';
import { WALL_BY_ID } from '../content/walls';
import { wallFootprint } from '../climbing/wallFrame';
import type { Ctx } from './GameScreen';
import { OBJECTS, ZONES, type ObjCategory } from '../content/objects';
import { WALL_TYPES, WALL_PALETTES, type WallTypeDef } from '../content/walls';
import { howToGet } from '../content/growth';
import { tooTall } from '../sim/layout';
import { wallSteps } from '../sim/growth';
import * as A from '../sim/actions';
import { money } from './common';
import { gradeLabel } from '../climbing/grades';
import { countZoneCells } from '../sim/layout';
import type { ZoneType } from '../sim/types';

const CAT_ICON: Record<string, string> = { Extras: '🛝', Spa: '🧖', Reception: '🛎️', Changing: '🚪', Hygiene: '🚿', 'Café': '☕', Retail: '🛍️', Seating: '🛋️', Training: '🏋️', Staff: '🗂️', Kids: '🧸', Events: '🏆', Decor: '🪴', Safety: '⛑️', Rewards: '🏅' };

function WallProfileIcon({ def }: { def: WallTypeDef }) {
  // side view of the wall profile: x = outward overhang, y = height
  let x = 0, y = 0;
  const pts: [number, number][] = [[0, 0]];
  for (const s of def.profile) { const a = (s.angle * Math.PI) / 180; x += Math.sin(a) * s.len; y += Math.cos(a) * s.len; pts.push([x, y]); }
  const maxY = Math.max(4, ...pts.map((p) => p[1])), minX = Math.min(0, ...pts.map((p) => p[0])), maxX = Math.max(1, ...pts.map((p) => p[0]));
  const sc = 30 / Math.max(maxY, maxX - minX);
  const P = pts.map(([px, py]) => `${5 + (px - minX) * sc},${36 - py * sc}`).join(' ');
  return <svg width="40" height="40" viewBox="0 0 40 40"><line x1="2" x2="38" y1="36.5" y2="36.5" stroke="var(--text-3)" /><polyline points={P} fill="none" stroke="var(--accent)" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" /></svg>;
}

/** Little floor plan of a blueprint, back wall at the top. */
function MiniPlan({ b }: { b: Blueprint }) {
  const S = 86, k = Math.min(S / b.w, 62 / b.d), size = (w: number, d: number, r: number) => (r & 1 ? [d, w] : [w, d]);
  return <svg width={b.w * k} height={b.d * k} viewBox={`0 0 ${b.w} ${b.d}`} style={{ borderRadius: 4, background: 'rgba(255,255,255,.06)' }}>
    {b.zones.map((z, i) => <rect key={'z' + i} x={z.x0} y={z.z0} width={z.x1 - z.x0} height={z.z1 - z.z0} fill={ZONE_BY_ID[z.z as keyof typeof ZONE_BY_ID]?.color ?? '#888'} opacity=".28" />)}
    {b.walls.map((w, i) => { const f = wallFootprint(w.t, w.w), [a, c] = size(w.w, f.d, w.r), t = Math.max(0.7, f.baseZ);
      return <g key={'w' + i}><rect x={w.x} y={w.z} width={a} height={c} fill="#2f4d6b" />{w.r === 0 ? <rect x={w.x} y={w.z} width={a} height={t} fill={w.c ?? '#c8a57a'} /> : w.r === 3 ? <rect x={w.x} y={w.z} width={t} height={c} fill={w.c ?? '#c8a57a'} /> : w.r === 1 ? <rect x={w.x + a - t} y={w.z} width={t} height={c} fill={w.c ?? '#c8a57a'} /> : <rect x={w.x} y={w.z + c - t} width={a} height={t} fill={w.c ?? '#c8a57a'} />}</g>; })}
    {b.objs.map((o, i) => { const d = OBJ_BY_ID[o.t]; if (!d) return null; const [a, c] = size(d.w, d.d, o.r); return <rect key={'o' + i} x={o.x + 0.1} y={o.z + 0.1} width={a - 0.2} height={c - 0.2} rx=".18" fill={o.t === 'plant' ? '#6fa95c' : '#e9d8b8'} opacity=".92" />; })}
    {(b.parts ?? []).map((p, i) => <line key={'p' + i} x1={p.x} y1={p.z} x2={p.x + (p.dir === 0 ? 1 : 0)} y2={p.z + (p.dir === 1 ? 1 : 0)} stroke={p.door ? '#f0a35a' : '#dfe6ec'} strokeWidth=".14" strokeDasharray={p.door ? '.2 .15' : undefined} />)}
  </svg>;
}
const bpCost = (sim: Ctx['sim'], b: Blueprint) => b.objs.reduce((s, o) => s + (OBJ_BY_ID[o.t]?.cost ?? 0), 0) + b.walls.reduce((s, w) => s + (WALL_BY_ID[w.t] ? A.wallCost(w.t, w.w) : 0), 0) + b.zones.reduce((s, z) => s + (z.x1 - z.x0) * (z.z1 - z.z0) * 12, 0) + (sim ? 0 : 0);
const bpNeeds = (sim: Ctx['sim'], b: Blueprint) => [...new Set([...[...b.objs.map((o) => OBJ_BY_ID[o.t]?.unlock), ...b.walls.map((w) => WALL_BY_ID[w.t]?.unlock)].filter((r): r is string => !!r && !sim.has(r)).map(howToGet), ...b.walls.map((w) => tooTall(sim.st, w.t)).filter((r): r is string => !!r)])];

/** What to do before this wall can go up, each with a way straight to it. */
export function WallSteps({ ctx, id }: { ctx: Ctx; id: string }) {
  const steps = wallSteps(ctx.sim, id); if (!steps.length) return null;
  return <div className="wallsteps">{steps.map((s) => <div key={s.text} className="row"><span>{s.text}</span><span className="spacer" />{s.tab && <span role="button" tabIndex={0} className="btn small" onClick={(e) => { e.stopPropagation(); ctx.openPanel('grow', s.tab); }}>Show me</span>}</div>)}</div>;
}

export function BuildDrawer({ ctx, mode, close, initialCat }: { ctx: Ctx; mode: 'build' | 'walls' | 'zones'; close: () => void; initialCat?: string }) {
  const { sim } = ctx;
  const [cat, setCat] = useState<string>(initialCat ?? (mode === 'walls' ? 'Bouldering' : 'Climbing'));
  const rooms = BLUEPRINT_GROUPS.includes(cat) && mode === 'build' && cat !== 'Training' || cat === 'Training rooms';
  const [mine, setMine] = useState(myBlueprints);
  const [color, setColor] = useState(WALL_PALETTES[0].color);
  const t = ctx.tool;
  const title = mode === 'walls' ? 'Climbing walls' : mode === 'build' ? 'Build' : 'Rooms & layout';

  let body;
  if (mode === 'walls') {
    const groups = ['Bouldering', 'The big drop', 'Show-stoppers', 'Roped', 'Training', 'Kids'];
    body = <>
      <div className="catrow">{groups.map((g) => <button key={g} className={cat === g ? 'on' : ''} onClick={() => setCat(g)}>{g}</button>)}</div>
      <div className="col" style={{ gap: 4 }}>
        <span className="dim" style={{ fontSize: 11 }}>Panel colour</span>
        <div className="row" style={{ gap: 5 }}>{WALL_PALETTES.map((p) => <button key={p.id} title={p.name} onClick={() => { setColor(p.color); if (t.kind === 'wall') ctx.setTool({ ...t, color: p.color }); }} style={{ width: 22, height: 22, borderRadius: 6, background: p.color, border: color === p.color ? '2px solid var(--accent)' : '1px solid var(--line-2)', cursor: 'pointer' }} />)}</div>
      </div>
      {WALL_TYPES.filter((w) => w.group === cat).map((w) => {
        const u = A.unlockedWall(sim, w.id);
        const on = t.kind === 'wall' && t.type === w.id;
        const width = on ? t.width : w.defW;
        return (
          <button key={w.id} className={`item ${on ? 'on' : ''} ${u.ok ? '' : 'locked'}`} onClick={() => u.ok && ctx.setTool({ kind: 'wall', type: w.id, rot: t.kind === 'wall' ? t.rot : 0, width: w.defW, color, auto: true })}>
            <div className="ic"><WallProfileIcon def={w} /></div>
            <div style={{ flex: 1 }}>
              <div className="row"><span className="name">{w.name}</span><span className="spacer" /><span className="price">{money(A.wallCost(w.id, width))}</span></div>
              <div className="desc">{w.desc}</div>
              <div className="row" style={{ marginTop: 4, flexWrap: 'wrap', gap: 4 }}>
                <span className="tag">{gradeLabel(w.gradeRange[0], w.discipline)}–{gradeLabel(w.gradeRange[1], w.discipline)}</span>
                <span className="tag">{w.minW}–{w.maxW} m wide</span>
                <span className="tag">£{w.costPerM.toLocaleString()}/m</span>
              </div>
              {!u.ok && <WallSteps ctx={ctx} id={w.id} />}
              {on && <div className="row" style={{ marginTop: 6 }} onClick={(e) => e.stopPropagation()}>
                <span className="muted">Width</span>
                <input type="range" min={w.minW} max={w.maxW} value={t.width} onChange={(e) => ctx.setTool({ ...t, width: +e.target.value })} />
                <b>{t.width} m</b>
              </div>}
            </div>
          </button>
        );
      })}
    </>;
  } else if (mode === 'build') {
    const cats = Array.from(new Set(OBJECTS.map((o) => o.cat))) as ObjCategory[];
    const groups = BLUEPRINT_GROUPS.map((g) => (g === 'Training' ? 'Training rooms' : g));
    const list = cat === 'My blueprints' ? mine : BLUEPRINTS.filter((b) => b.group === (cat === 'Training rooms' ? 'Training' : cat));
    const tabs = <div className="segment">
      <button className={rooms ? 'on' : ''} onClick={() => setCat('Climbing')}>Ready-made rooms</button>
      <button className={rooms ? '' : 'on'} onClick={() => setCat('Reception')}>Single items</button>
    </div>;
    if (rooms) body = <>
      {tabs}
      <div className="catrow">{groups.map((c) => <button key={c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>{c === 'Training rooms' ? 'Training' : c}</button>)}</div>
      {cat === 'My blueprints' && <button className={`btn ${t.kind === 'capture' ? 'active' : 'primary'}`} onClick={() => ctx.setTool({ kind: 'capture' })}>Save part of my gym as a blueprint</button>}
      {cat === 'My blueprints' && !mine.length && <span className="muted" style={{ lineHeight: 1.45 }}>Drag a box round any corner of your gym you like and it's saved here, ready to stamp down again in this gym or any other.</span>}
      {list.map((b) => {
        const needs = bpNeeds(sim, b), on = t.kind === 'blueprint' && t.bp.id === b.id;
        return <div key={b.id} role="button" tabIndex={0} className={`item bp ${on ? 'on' : ''} ${needs.length ? 'locked' : ''}`} onClick={() => !needs.length && ctx.setTool({ kind: 'blueprint', bp: b, rot: 0, auto: true })}>
          <div className="plan"><MiniPlan b={b} /></div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="row">{b.custom ? <input className="bpname" value={b.name} maxLength={28} onClick={(e) => e.stopPropagation()} onChange={(e) => { const l = mine.map((q) => (q.id === b.id ? { ...q, name: e.target.value } : q)); setMine(l); saveBlueprints(l); }} /> : <span className="name">{b.name}</span>}<span className="spacer" /><span className="price">{money(bpCost(sim, b))}</span></div>
            <div className="desc">{b.desc}</div>
            <div className="row" style={{ marginTop: 4, gap: 4, flexWrap: 'wrap' }}>
              {!b.custom && <span className="tag">{b.w}×{b.d} m</span>}
              {needs.map((r) => <span key={r} className="tag bad">{r}</span>)}
              {b.custom && <button className="btn small ghost" onClick={(e) => { e.stopPropagation(); const l = mine.filter((q) => q.id !== b.id); setMine(l); saveBlueprints(l); }}>Delete</button>}
            </div>
          </div>
        </div>;
      })}
    </>; else body = <>
      {tabs}
      <div className="catrow">{cats.map((c) => <button key={c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>{c}</button>)}</div>
      {OBJECTS.filter((o) => o.cat === cat).map((o) => {
        const u = A.unlockedObject(sim, o.id);
        const on = t.kind === 'object' && t.type === o.id;
        return (
          <button key={o.id} className={`item ${on ? 'on' : ''} ${u.ok ? '' : 'locked'}`} onClick={() => u.ok && ctx.setTool({ kind: 'object', type: o.id, rot: t.kind === 'object' ? t.rot : 0, auto: true })}>
            <div className="ic">{CAT_ICON[o.cat] ?? '▫️'}</div>
            <div style={{ flex: 1 }}>
              <div className="row"><span className="name">{o.name}</span><span className="spacer" /><span className="price">{money(o.cost)}</span></div>
              <div className="desc">{o.desc}</div>
              <div className="row" style={{ marginTop: 4, flexWrap: 'wrap', gap: 4 }}>
                <span className="tag">{o.w}×{o.d} m</span>
                {o.upkeep > 0 && <span className="tag">£{o.upkeep}/day</span>}
                {o.zone && <span className="tag">{o.zone.join(' / ')}</span>}
                {o.staffRole && <span className="tag warn">needs {o.staffRole}</span>}
                {!u.ok && <span className="tag bad">{u.reason}</span>}
              </div>
            </div>
          </button>
        );
      })}
    </>;
  } else {
    const zoneBtn = (z: ZoneType, name: string, color: string, desc: string, locked?: string) => {
      const on = t.kind === 'zone' && t.zone === z;
      return (
        <button key={z} className={`item ${on ? 'on' : ''} ${locked ? 'locked' : ''}`} onClick={() => !locked && ctx.setTool({ kind: 'zone', zone: z })}>
          <div className="ic" style={{ background: color }} />
          <div style={{ flex: 1 }}>
            <div className="row"><span className="name">{name}</span><span className="spacer" /><span className="dim">{z !== 'none' ? `${countZoneCells(sim.st, z)} m²` : ''}</span></div>
            <div className="desc">{desc}</div>
            {locked && <span className="tag bad">{locked}</span>}
          </div>
        </button>
      );
    };
    body = <>
      <h4>Partitions</h4>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        {(['wall', 'door', 'window', 'remove'] as const).map((m) => <button key={m} className={`btn small ${t.kind === 'partition' && t.mode === m ? 'active' : ''}`} onClick={() => ctx.setTool({ kind: 'partition', mode: m })}>{m === 'wall' ? 'Wall £90' : m === 'door' ? 'Door £220' : m === 'window' ? 'Window £160' : 'Remove'}</button>)}
      </div>
      <h4 style={{ marginTop: 6 }}>Zones · £12/m²</h4>
      <div className="dim" style={{ fontSize: 11.5 }}>Facilities only work in the right room. Climbing walls can go anywhere with open floor.</div>
      {ZONES.map((z) => zoneBtn(z.id, z.name, z.color, z.desc, z.unlock && !sim.has(z.unlock) ? howToGet(z.unlock) : undefined))}
      {zoneBtn('none', 'Open floor (erase)', 'repeating-linear-gradient(45deg,#333 0 4px,#222 4px 8px)', 'Clear zoning back to open climbing floor.')}
    </>;
  }

  return (
    <div className="drawer">
      <div className="phead" style={{ padding: '12px 14px 8px', display: 'flex', alignItems: 'center', borderBottom: '1px solid var(--line)' }}>
        <h3>{title}</h3><span className="spacer" /><button className="btn small ghost" onClick={close}>✕</button>
      </div>
      <div className="pbody">{body}</div>
    </div>
  );
}
