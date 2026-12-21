import { useState } from 'react';
import type { Ctx } from './GameScreen';
import { OBJECTS, ZONES, type ObjCategory } from '../content/objects';
import { WALL_TYPES, WALL_PALETTES, type WallTypeDef } from '../content/walls';
import { RESEARCH_BY_ID } from '../content/research';
import * as A from '../sim/actions';
import { money } from './common';
import { gradeLabel } from '../climbing/grades';
import { countZoneCells } from '../sim/layout';
import type { ZoneType } from '../sim/types';

const CAT_ICON: Record<string, string> = { Reception: '🛎️', Changing: '🚪', Hygiene: '🚿', 'Café': '☕', Retail: '🛍️', Seating: '🛋️', Training: '🏋️', Staff: '🗂️', Kids: '🧸', Events: '🏆', Decor: '🪴', Safety: '⛑️' };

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

export function BuildDrawer({ ctx, mode, close, initialCat }: { ctx: Ctx; mode: 'build' | 'walls' | 'zones'; close: () => void; initialCat?: string }) {
  const { sim } = ctx;
  const [cat, setCat] = useState<string>(initialCat ?? (mode === 'walls' ? 'Bouldering' : 'Reception'));
  const [color, setColor] = useState(WALL_PALETTES[0].color);
  const t = ctx.tool;
  const title = mode === 'walls' ? 'Climbing walls' : mode === 'build' ? 'Facilities' : 'Rooms & layout';

  let body;
  if (mode === 'walls') {
    const groups = ['Bouldering', 'Roped', 'Training', 'Kids'];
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
          <button key={w.id} className={`item ${on ? 'on' : ''} ${u.ok ? '' : 'locked'}`} onClick={() => u.ok && ctx.setTool({ kind: 'wall', type: w.id, rot: t.kind === 'wall' ? t.rot : 0, width: w.defW, color })}>
            <div className="ic"><WallProfileIcon def={w} /></div>
            <div style={{ flex: 1 }}>
              <div className="row"><span className="name">{w.name}</span><span className="spacer" /><span className="price">{money(A.wallCost(w.id, width))}</span></div>
              <div className="desc">{w.desc}</div>
              <div className="row" style={{ marginTop: 4, flexWrap: 'wrap', gap: 4 }}>
                <span className="tag">{gradeLabel(w.gradeRange[0], w.discipline)}–{gradeLabel(w.gradeRange[1], w.discipline)}</span>
                <span className="tag">{w.minW}–{w.maxW} m wide</span>
                <span className="tag">£{w.costPerM.toLocaleString()}/m</span>
                {!u.ok && <span className="tag bad">{w.research ? `Research: ${RESEARCH_BY_ID[w.research]?.name}` : u.reason}</span>}
              </div>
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
    body = <>
      <div className="catrow">{cats.map((c) => <button key={c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>{c}</button>)}</div>
      {OBJECTS.filter((o) => o.cat === cat).map((o) => {
        const u = A.unlockedObject(sim, o.id);
        const on = t.kind === 'object' && t.type === o.id;
        return (
          <button key={o.id} className={`item ${on ? 'on' : ''} ${u.ok ? '' : 'locked'}`} onClick={() => u.ok && ctx.setTool({ kind: 'object', type: o.id, rot: t.kind === 'object' ? t.rot : 0 })}>
            <div className="ic">{CAT_ICON[o.cat] ?? '▫️'}</div>
            <div style={{ flex: 1 }}>
              <div className="row"><span className="name">{o.name}</span><span className="spacer" /><span className="price">{money(o.cost)}</span></div>
              <div className="desc">{o.desc}</div>
              <div className="row" style={{ marginTop: 4, flexWrap: 'wrap', gap: 4 }}>
                <span className="tag">{o.w}×{o.d} m</span>
                {o.upkeep > 0 && <span className="tag">£{o.upkeep}/day</span>}
                {o.zone && <span className="tag">{o.zone.join(' / ')}</span>}
                {o.staffRole && <span className="tag warn">needs {o.staffRole}</span>}
                {!u.ok && <span className="tag bad">{o.research ? `Research: ${RESEARCH_BY_ID[o.research]?.name}` : u.reason}</span>}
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
            {locked && <span className="tag bad">Research: {locked}</span>}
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
      {ZONES.map((z) => zoneBtn(z.id, z.name, z.color, z.desc, z.research && !sim.has(z.research) ? RESEARCH_BY_ID[z.research]?.name : undefined))}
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
