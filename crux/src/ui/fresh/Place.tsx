// What's in your hand: a picture, the price, and only the buttons that make sense for it.
import { useRef, type ReactNode, type RefObject } from 'react';
import type { Ctx, Tool } from '../GameScreen';
import { OBJ_BY_ID, ZONE_BY_ID } from '../../content/objects';
import { WALL_BY_ID, WALL_PALETTES } from '../../content/walls';
import { blueprintPrice, wallPrice } from '../../sim/planning';
import { countZoneCells } from '../../sim/layout';
import { canUndo } from '../../sim/undo';
import { money } from '../common';
import { Glyph, Pic, hasPic } from './art';
import { paint } from './Shelf';
import { tap } from './bits';

export function Place({ ctx, touch, hintRef, ready, rotate, confirm, done }: { ctx: Ctx; touch: boolean; hintRef: RefObject<HTMLDivElement | null>; ready: boolean; rotate: () => void; confirm: () => void; done: () => void }) {
  const t = ctx.tool, st = ctx.sim.st, then = useRef<Tool | null>(null);
  if (t.kind === 'select') { then.current = null; return null; }
  if (then.current && t.kind !== 'zone') then.current = null;
  const back = then.current as Extract<Tool, { kind: 'object' }> | null;
  const spin = t.kind === 'object' || t.kind === 'wall' || t.kind === 'blueprint' || t.kind === 'move';
  let pic: ReactNode = null, name = '', price = '', how = '';
  const def = t.kind === 'wall' ? WALL_BY_ID[t.type] : null, o = t.kind === 'object' ? OBJ_BY_ID[t.type] : null;
  if (o) { pic = <Pic kind="objects" id={o.id} />; name = o.name; price = money(o.cost); how = touch ? 'Drag it into place' : 'Click to place. Drag for a row'; }
  else if (def && t.kind === 'wall') { pic = <Pic kind="walls" id={def.id} />; name = def.name; price = money(wallPrice(st, def.id, t.width)); how = touch ? 'Tap to place, or drag for a longer one' : 'Click to place, or drag for a longer one'; }
  else if (t.kind === 'blueprint') { pic = hasPic('rooms', t.bp.id) ? <Pic kind="rooms" id={t.bp.id} /> : <Glyph n="copy" />; name = t.bp.name; price = money(blueprintPrice(st, t.bp)); how = touch ? 'Drag it into place' : 'Click to place the whole room'; }
  else if (t.kind === 'move') { pic = <Pic kind={t.isWall ? 'walls' : 'objects'} id={t.type} />; name = `Move ${(t.isWall ? WALL_BY_ID : OBJ_BY_ID)[t.type].name}`; how = touch ? 'Drag it to its new spot' : 'Click its new spot'; }
  else if (t.kind === 'zone') { const z = t.zone === 'none' ? null : ZONE_BY_ID[t.zone as keyof typeof ZONE_BY_ID]; pic = <i className="sw" style={{ background: z?.color ?? '#cfd8df' }}><Glyph n={z ? 'brush' : 'rubber'} /></i>; name = z ? `${z.name} floor` : 'Open floor'; price = z ? '£12 a square' : ''; how = 'Drag over the floor to paint it'; }
  else if (t.kind === 'partition') { pic = <Glyph n={{ wall: 'part', door: 'door', window: 'window', remove: 'rubber' }[t.mode]} />; name = { wall: 'Inside wall', door: 'Doorway', window: 'Window', remove: 'Rub out' }[t.mode]; price = { wall: '£90', door: '£220', window: '£160', remove: 'Free' }[t.mode]; how = touch ? 'Tap the edge of a square' : 'Click the edge of a square'; }
  else if (t.kind === 'expand') { pic = <Glyph n="land" />; name = 'Buy land'; how = touch ? 'Tap a plot next to your building' : 'Click a plot next to your building'; }
  else if (t.kind === 'remove') { pic = <Glyph n="bin" />; name = 'Remove things'; how = touch ? 'Tap something, then Remove' : 'Click something to remove it'; }
  else if (t.kind === 'capture') { pic = <Glyph n="copy" />; name = 'Save a room'; how = 'Drag a box round the part you want to copy'; }
  else { pic = <Glyph n="team" />; name = 'Carrying somebody'; how = 'Pick where to put them down'; }
  const need = o?.zone?.length && !o.zone.some((z) => countZoneCells(st, z)) ? ZONE_BY_ID[o.zone[0] as keyof typeof ZONE_BY_ID] : null, undo = canUndo(ctx.sim);
  return <div className={`f-place k-${t.kind}`}>
    <div className="who"><span className="art">{pic}</span><div className="tx"><div className="nm"><b>{name}</b>{price && <span>{price}</span>}</div>{touch && <div ref={hintRef} className="hint">{' '}</div>}<small>{how}</small></div></div>
    {need && <button className="f-need" onClick={tap(() => { then.current = t; ctx.setTool({ kind: 'zone', zone: need.id }); })}><i style={{ background: need.color }}><Glyph n="brush" /></i><span>This goes on a {need.name.toLowerCase()} floor. <u>Paint some first</u></span></button>}
    {back && t.kind === 'zone' && <button className="f-need" onClick={tap(() => { then.current = null; ctx.setTool(back); })}><i><Glyph n="tick" /></i><span>Floor painted? <u>Place the {OBJ_BY_ID[back.type].name.toLowerCase()}</u></span></button>}
    {def && t.kind === 'wall' && <div className="opts">
      <span className="f-step"><button aria-label="Narrower" disabled={t.width <= def.minW} onClick={tap(() => ctx.setTool({ ...t, width: Math.max(Math.ceil(def.minW), t.width - 1) }))}><Glyph n="minus" /></button><b>{t.width} m</b><button aria-label="Wider" disabled={t.width >= def.maxW} onClick={tap(() => ctx.setTool({ ...t, width: Math.min(def.maxW, t.width + 1) }))}><Glyph n="plus" /></button></span>
      <div className="f-sw">{WALL_PALETTES.map((p) => <button key={p.id} aria-label={p.name} title={p.name} aria-pressed={t.color === p.color} className={t.color === p.color ? 'on' : ''} style={{ background: p.color }} onClick={tap(() => { paint.color = p.color; ctx.setTool({ ...t, color: p.color }); })} />)}</div>
    </div>}
    <div className="go">
      <button className="f-big ghost" onClick={tap(done)}>{t.kind === 'carry' || t.kind === 'move' ? 'Cancel' : 'Done'}</button>
      {t.kind !== 'carry' && <button className="f-big sq" aria-label={undo ? `Undo: ${undo}` : 'Undo'} title={undo ? `Undo: ${undo}` : 'Nothing to undo'} disabled={!undo} onClick={ctx.undo}><Glyph n="undo" /></button>}
      {spin && <button className="f-big sq" aria-label="Turn it round" title="Turn it round (R)" onClick={tap(rotate)}><Glyph n="turn" /></button>}
      {touch && (spin || t.kind === 'remove') && <button className={`f-big main ${t.kind === 'remove' ? 'bad' : ''}`} disabled={!ready} onClick={confirm}>{t.kind === 'remove' ? 'Remove' : t.kind === 'move' ? 'Move here' : 'Build'}</button>}
    </div>
  </div>;
}
