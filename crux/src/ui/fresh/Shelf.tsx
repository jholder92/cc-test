// The build shelf: one place for everything you can build, shown as pictures.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Ctx } from '../GameScreen';
import { BLUEPRINTS, type Blueprint } from '../../content/blueprints';
import { OBJECTS, OBJ_BY_ID, ZONE_BY_ID, type ObjDef } from '../../content/objects';
import { WALL_BY_ID, WALL_PALETTES, WALL_TYPES, type WallTypeDef } from '../../content/walls';
import { CRAVING_BY_ID } from '../../content/town';
import { howToGet } from '../../content/growth';
import { blueprintPrice, myBlueprints, saveBlueprints, wallPrice } from '../../sim/planning';
import { countZoneCells, tooTall } from '../../sim/layout';
import { nextRoof } from '../../sim/growth';
import { stepsNow } from '../../sim/pace';
import { showStep } from './steps';
import { canUndo } from '../../sim/undo';
import { town } from '../../sim/town';
import * as A from '../../sim/actions';
import type { ZoneType } from '../../sim/types';
import { audio } from '../../audio/audio';
import { WallSteps } from '../BuildDrawer';
import { WantIcon } from '../wants';
import { money } from '../common';
import { Glyph, Icon, Pic, hasPic } from './art';
import { tap } from './bits';
import { CATS, CAT_BY_ID, catOfWalls, objectsIn, recents, used, wallsIn, type Pick } from './shelf-data';

export const bpNeeds = (ctx: Ctx, b: Blueprint) => [...new Set([...[...b.objs.map((o) => OBJ_BY_ID[o.t]?.unlock), ...b.walls.map((w) => WALL_BY_ID[w.t]?.unlock)].filter((r): r is string => !!r && !ctx.sim.has(r)).map(howToGet), ...b.walls.map((w) => tooTall(ctx.sim.st, w.t)).filter((r): r is string => !!r)])];
/** The colour the next wall will be built in, kept between visits to the shelf. */
export const paint = { color: WALL_PALETTES[0].color };
const ROOMS = Object.fromEntries(BLUEPRINTS.map((b) => [b.id, b]));
/** Things a gym can't really do without, and why. */
const BASICS: [string, string][] = [['desk', 'Nobody can check in without one'], ['shoe_rack', 'First-timers need to hire shoes'], ['toilet', 'People leave early without one'], ['bench', 'Somewhere to put shoes on'], ['lockers', 'Somewhere to leave a bag'], ['fountain', 'Everybody gets thirsty'], ['staff_table', 'Your team needs a proper break']];

export function Shelf({ ctx, cat, setCat }: { ctx: Ctx; cat: string; setCat: (c: string) => void }) {
  const { sim, tool: t } = ctx, st = sim.st;
  const [q, setQ] = useState(''), [stuck, setStuck] = useState<Pick | null>(null), [mine, setMine] = useState(myBlueprints);
  const box = useRef<HTMLDivElement>(null), chips = useRef<HTMLDivElement>(null);
  const c = CAT_BY_ID[cat] ?? CATS[0], wants = town(st).themes;
  useEffect(() => { box.current?.scrollTo({ top: 0 }); setStuck(null); chips.current?.querySelector<HTMLElement>('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [cat]);
  useEffect(() => { if (cat === 'mine') setMine(myBlueprints()); }, [cat, t.kind]);
  const wanted = (id: string) => wants.some((w) => CRAVING_BY_ID[w]?.build?.includes(id));

  const place = (p: Pick) => {
    audio.play('click'); setStuck(null); used(p);
    if (p.k === 'object') ctx.setTool({ kind: 'object', type: p.id, rot: 0, auto: true });
    else if (p.k === 'wall') ctx.setTool({ kind: 'wall', type: p.id, rot: 0, width: WALL_BY_ID[p.id].defW, color: paint.color, auto: true });
    else { const b = ROOMS[p.id] ?? mine.find((x) => x.id === p.id); if (b) ctx.setTool({ kind: 'blueprint', bp: b, rot: 0, auto: true }); }
  };
  const tile = (p: Pick, name: string, price: number, ok: boolean, extra?: ReactNode) => {
    const on = (t.kind === 'object' && p.k === 'object' || t.kind === 'wall' && p.k === 'wall') && t.type === p.id || t.kind === 'blueprint' && p.k === 'room' && t.bp.id === p.id;
    const pic = p.k === 'object' ? 'objects' : p.k === 'wall' ? 'walls' : 'rooms', poor = ok && !sim.canAfford(price);
    return <button key={p.k + p.id} className={`f-tile ${on ? 'on' : ''} ${ok ? '' : 'locked'} ${p.k === 'room' ? 'room' : ''}`} aria-pressed={on} aria-label={`${name}, ${money(price)}${ok ? '' : ', locked'}`} onClick={() => (ok ? place(p) : (audio.play('click'), setStuck(stuck?.id === p.id ? null : p)))}>
      <span className="art">{hasPic(pic, p.id) ? <Pic kind={pic} id={p.id} /> : <Glyph n="wall" />}{!ok && <i className="lk"><Glyph n="lock" /></i>}{ok && p.k === 'object' && wanted(p.id) && <i className="wt" title="People are asking for this"><Glyph n="heart" /></i>}{extra}</span>
      <b>{name}</b><span className={poor ? 'price poor' : 'price'}>{money(price)}</span>
    </button>;
  };
  const obj = (o: ObjDef) => tile({ k: 'object', id: o.id }, o.name, o.cost, A.unlockedObject(sim, o.id).ok);
  const wall = (w: WallTypeDef) => tile({ k: 'wall', id: w.id }, w.name, wallPrice(st, w.id, w.defW), A.unlockedWall(sim, w.id).ok);
  const room = (b: Blueprint) => tile({ k: 'room', id: b.id }, b.name, blueprintPrice(st, b), !bpNeeds(ctx, b).length, <em>{b.w} × {b.d} m</em>);
  const byPick = (p: Pick) => (p.k === 'object' ? OBJ_BY_ID[p.id] && obj(OBJ_BY_ID[p.id]) : p.k === 'wall' ? WALL_BY_ID[p.id] && wall(WALL_BY_ID[p.id]) : ROOMS[p.id] && room(ROOMS[p.id]));
  // what you can have now comes first
  const sorted = <T,>(l: T[], ok: (x: T) => boolean) => [...l.filter(ok), ...l.filter((x) => !ok(x))];
  const section = (title: string, tiles: ReactNode[], note?: string) => tiles.length > 0 && <section key={title}><h4>{title}{note && <span>{note}</span>}</h4><div className="f-tiles">{tiles}</div></section>;
  const zone = (z: ZoneType) => {
    const d = z === 'none' ? null : ZONE_BY_ID[z as keyof typeof ZONE_BY_ID], lock = d?.unlock && !sim.has(d.unlock) ? howToGet(d.unlock) : '', n = d ? countZoneCells(st, z) : 0;
    return <button key={z} className={`f-paint ${t.kind === 'zone' && t.zone === z ? 'on' : ''} ${lock ? 'locked' : ''}`} onClick={tap(() => (lock ? ctx.toast('info', `${d!.name} isn’t available yet`, lock) : ctx.setTool({ kind: 'zone', zone: z })))}>
      <i style={{ background: d?.color ?? 'repeating-linear-gradient(45deg,#7f8db8 0 6px,#a5b1d6 6px 12px)' }}><Glyph n={lock ? 'lock' : d ? 'brush' : 'rubber'} /></i><span><b>{d?.name ?? 'Back to open floor'}</b><small>{lock || (d ? `£12 a square${n ? `, ${n} m² now` : ''}` : 'Rubs out any room')}</small></span>
    </button>;
  };
  const why = stuck && (() => {
    const o = stuck.k === 'object' ? OBJ_BY_ID[stuck.id] : null, w = stuck.k === 'wall' ? WALL_BY_ID[stuck.id] : null, b = stuck.k === 'room' ? ROOMS[stuck.id] : null, d = o ?? w ?? b!;
    return <div className="f-stuck" role="status"><Pic kind={o ? 'objects' : w ? 'walls' : 'rooms'} id={stuck.id} /><div><b>{d.name}</b><p>{d.desc}</p>{w ? <WallSteps ctx={ctx} id={w.id} /> : <p className="how"><Glyph n="lock" />{o ? A.unlockedObject(sim, o.id).reason : bpNeeds(ctx, b!).join('. ')}</p>}{!w && <button className="btn small primary" onClick={tap(() => ctx.openPanel('grow'))}>See how to unlock things</button>}</div><button className="f-x" aria-label="Close" onClick={() => setStuck(null)}><Glyph n="close" /></button></div>;
  })();

  let body: ReactNode;
  const find = q.trim().toLowerCase();
  if (find) {
    const hit = (s: string) => s.toLowerCase().includes(find), os = OBJECTS.filter((o) => hit(o.name) || hit(o.cat)), ws = WALL_TYPES.filter((w) => hit(w.name) || hit(w.group)), bs = BLUEPRINTS.filter((b) => hit(b.name));
    body = <>{section('Whole rooms', bs.map(room))}{section('Walls', ws.map(wall))}{section('Pieces', os.map(obj))}{!os.length && !ws.length && !bs.length && <p className="f-none">Nothing called “{q}”. Try “seat”, “wall” or “coffee”.</p>}</>;
  } else if (cat === 'foryou') {
    const have = new Set(st.objects.map((o) => o.type)), missing = BASICS.filter(([id]) => !have.has(id)), rec = recents().slice(0, 6), step = stepsNow(st)[0];
    body = <>
      {wants.length > 0 && <section><h4>People are asking for</h4>{wants.map((w) => { const d = CRAVING_BY_ID[w], picks: Pick[] = [...(d.build ?? []).filter((id) => A.unlockedObject(sim, id).ok).map((id) => ({ k: 'object', id }) as Pick), ...(d.walls ? WALL_TYPES.filter((x) => x.group === d.walls && A.unlockedWall(sim, x.id).ok).slice(0, 3).map((x) => ({ k: 'wall', id: x.id }) as Pick) : [])].slice(0, 3);
        return <div key={w} className="f-want"><div className="hd"><WantIcon id={w} /><b>{d.name}</b></div>{picks.length ? <div className="f-tiles">{picks.map(byPick)}</div> : d.panel && <button className="btn" onClick={tap(() => ctx.openPanel(d.panel!))}>{d.panel === 'staff' ? 'Open your team' : 'Open your routes'}</button>}</div>; })}</section>}
      {missing.length > 0 && <section><h4>Your gym doesn’t have these yet</h4><div className="f-basics">{missing.slice(0, 4).map(([id, s]) => <button key={id} onClick={() => place({ k: 'object', id })}><Pic kind="objects" id={id} /><span><b>{OBJ_BY_ID[id].name}</b><small>{s}</small></span><i>{money(OBJ_BY_ID[id].cost)}</i></button>)}</div></section>}
      {step && <section><h4>Next step</h4><button className="f-next" onClick={tap(() => showStep(ctx, step.id))}><Icon n="goals" /><span><b>{step.label}</b><small>{step.tip}</small></span><i>+£{step.pay}</i></button></section>}
      {section('You used these last', rec.map(byPick).filter(Boolean) as ReactNode[])}
      {!wants.length && !missing.length && section('Good to have', ['tree', 'sofa', 'mural', 'neon', 'slide', 'fingerboard'].map((id) => obj(OBJ_BY_ID[id])))}
    </>;
  } else if (cat === 'frame') {
    const act = (icon: string, name: string, note: string, on: boolean, go: () => void) => <button key={name} className={`f-act ${on ? 'on' : ''}`} onClick={tap(go)}><Icon n={icon} /><b>{name}</b><small>{note}</small></button>;
    const part = (m: 'wall' | 'door' | 'window' | 'remove', icon: string, name: string, note: string) => act(icon, name, note, t.kind === 'partition' && t.mode === m, () => ctx.setTool({ kind: 'partition', mode: m }));
    const roof = nextRoof(st);
    body = <>
      <section><h4>Inside walls</h4><div className="f-acts">{part('wall', 'part', 'Wall', '£90 a metre')}{part('door', 'door', 'Doorway', '£220')}{part('window', 'window', 'Window', '£160')}{part('remove', 'rubber', 'Rub out', 'Free')}</div></section>
      <section><h4>Make it bigger</h4><div className="f-acts">{act('land', 'Buy land', A.nextPlot(sim) !== null ? 'Next door' : 'None left', t.kind === 'expand', () => ctx.setTool({ kind: 'expand' }))}{act('roof', 'Raise the roof', roof ? `Now ${st.lot.height ?? 0} m` : 'As high as it goes', false, () => ctx.openPanel('grow', 'building'))}</div></section>
      <section><h4>Your own rooms</h4><div className="f-acts">{act('copy', 'Save a room', 'Copy part of your gym', t.kind === 'capture', () => ctx.setTool({ kind: 'capture' }))}</div>
        {mine.length > 0 && <div className="f-mine">{mine.map((b) => { const no = bpNeeds(ctx, b); return <div key={b.id}><input value={b.name} maxLength={28} aria-label="Name of this room" onChange={(e) => { const l = mine.map((x) => (x.id === b.id ? { ...x, name: e.target.value } : x)); setMine(l); saveBlueprints(l); }} /><span>{money(blueprintPrice(st, b))}</span><button className="btn small primary" disabled={!!no.length} title={no.join('. ')} onClick={() => place({ k: 'room', id: b.id })}>Place</button><button className="f-x" aria-label={`Delete ${b.name}`} onClick={tap(() => { const l = mine.filter((x) => x.id !== b.id); setMine(l); saveBlueprints(l); })}><Glyph n="bin" /></button></div>; })}</div>}</section>
      <section><h4>Every kind of floor <span>Rooms only work on the right floor</span></h4><div className="f-paints">{(Object.keys(ZONE_BY_ID) as ZoneType[]).map(zone)}{zone('none')}</div></section>
    </>;
  } else {
    const bs = (c.rooms ?? []).map((id) => ROOMS[id]).filter(Boolean), ws = wallsIn(c), os = objectsIn(c);
    body = <>
      {ws.length > 0 && <div className="f-sw"><span>Wall colour</span>{WALL_PALETTES.map((p) => <button key={p.id} aria-label={p.name} title={p.name} aria-pressed={paint.color === p.color} className={paint.color === p.color ? 'on' : ''} style={{ background: p.color }} onClick={tap(() => { paint.color = p.color; ctx.setTool(t.kind === 'wall' ? { ...t, color: p.color } : { ...t }); })} />)}</div>}
      {section('Whole rooms', sorted(bs, (b) => !bpNeeds(ctx, b).length).map(room), 'Everything in one go')}
      {section(c.id === 'wow' ? 'Show-off walls' : 'Walls', sorted(ws, (w) => A.unlockedWall(sim, w.id).ok).map(wall))}
      {section('Pieces', sorted(os, (o) => A.unlockedObject(sim, o.id).ok).map(obj))}
      {!!c.zones?.length && <section><h4>Floor <span>Pieces need the right one under them</span></h4><div className="f-paints">{c.zones.map(zone)}</div></section>}
    </>;
  }
  const undo = canUndo(sim);
  return <div className="f-shelf" style={{ ['--cat' as string]: c.color }}>
    <div className="f-tools">
      <label className="f-find"><Glyph n="search" /><input type="text" value={q} placeholder="Find something" aria-label="Find something to build" onChange={(e) => setQ(e.target.value)} />{q && <button aria-label="Clear" onClick={() => setQ('')}><Glyph n="close" /></button>}</label>
      <button className="f-tool" disabled={!undo} title={undo ? `Undo: ${undo}` : 'Nothing to undo'} onClick={ctx.undo}><Glyph n="undo" /><span>Undo</span></button>
      <button className={`f-tool ${t.kind === 'remove' ? 'on' : ''}`} onClick={tap(() => ctx.setTool({ kind: 'remove' }))}><Glyph n="bin" /><span>Remove</span></button>
    </div>
    {!find && <div className="f-cats" ref={chips}>{CATS.map((k) => <button key={k.id} className={k.id === c.id ? 'on' : ''} aria-pressed={k.id === c.id} style={{ ['--cat' as string]: k.color }} onClick={tap(() => setCat(k.id))}><Pic kind={k.pic[0]} id={k.pic[1]} /><span>{k.name}</span>{k.id === 'foryou' && wants.length > 0 && <i>{wants.length}</i>}</button>)}</div>}
    <div className="f-body" ref={box}>{body}</div>
    {why}
  </div>;
}
export const wallCat = catOfWalls;
