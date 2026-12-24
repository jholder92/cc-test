// The new interface. Five big buttons, and only ever one thing open at a time.
import { DEV_MODE } from '../../game/dev';
import { DevCard } from '../panels/DevCard';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import type { Ctx } from '../GameScreen';
import type { PanelId } from '../hud';
import { NEWS } from '../../content/brands';
import { growReady } from '../../sim/growth';
import { asks } from '../../sim/team';
import { town } from '../../sim/town';
import { sponsors } from '../../sim/sponsors';
import { Inspector } from '../Inspector';
import { MapButton } from '../wants';
import { Sheet } from '../mobile';
import { PanelBody } from '../panels/Panel';
import { audio } from '../../audio/audio';
import { Glyph, Icon } from './art';
import { tap } from './bits';
import { Shelf } from './Shelf';
import { Place } from './Place';
import { Team } from './Team';
import { Events } from './Events';
import { Money } from './Money';
import { Top } from './Top';
import './fresh.css';

export type SheetId = 'build' | 'team' | 'events' | 'money' | 'gym';
export interface Open { id: SheetId; tab?: string; n?: number }
const DOCK: [SheetId, string, string][] = [['build', 'Build', '#ec5f14'], ['team', 'Team', '#2478ee'], ['events', 'Events', '#e0317f'], ['money', 'Money', '#12924f'], ['gym', 'My gym', '#7a4df0']];
const COLOR = Object.fromEntries(DOCK.map(([id, , c]) => [id, c])) as Record<SheetId, string>;
/** Where each of the older panels lives now. */
export function openFor(p: PanelId, tab?: string): Open {
  if (p === 'staff') return { id: 'team', tab }; if (p === 'finance') return { id: 'money', tab }; if (p === 'programme') return { id: 'events', tab };
  return { id: 'gym', tab: tab ? `${p}:${tab}` : p === 'town' ? 'town:wants' : p };
}
/** the pages inside My gym */
const PAGES: [string, [string, string, string][]][] = [
  ['Run it', [['routes', 'Routes', 'holds'], ['people', 'Climbers', 'team'], ['rep', 'Reputation', 'star'], ['grow', 'Grow', 'grow'], ['goals', 'Goals', 'goals'], ['town:rules', 'House rules', 'rules']]],
  ['Around town', [['town:wants', 'What people want', 'wants'], ['town:today', 'Today', 'today'], ['town:feed', NEWS.feed, 'feed'], ['town:sponsors', 'Sponsors', 'sponsors'], ['contracts', 'Contracts', 'contracts'], ['town:faces', 'Regulars', 'faces'], ['town:rivals', 'Other gyms', 'rivals'], ['town:prizes', 'Rewards', 'prizes'], ['town:album', 'Scrapbook', 'album']]],
  ['Game', [['messages', 'Messages', 'messages'], ['save', 'Save and load', 'save'], ['settings', 'Settings', 'settings']]],
];
const PAGE_NAME: Record<string, string> = Object.fromEntries(PAGES.flatMap(([, l]) => l.map(([id, n]) => [id, n])));
const PAGE_ICON: Record<string, string> = Object.fromEntries(PAGES.flatMap(([, l]) => l.map(([id, , i]) => [id, i])));
const pageName = (t: string) => PAGE_NAME[t] ?? PAGE_NAME[t.split(':')[0]] ?? (t.startsWith('town') ? 'Around town' : 'My gym');

function Hub({ ctx, go }: { ctx: Ctx; go: (t: string) => void }) {
  const st = ctx.sim.st, dot: Record<string, boolean> = { grow: growReady(st), contracts: st.contracts.some((c) => c.status === 'offer'), messages: st.messages.some((m) => !m.read), 'town:today': town(st).challenge?.status === 'offer', 'town:sponsors': sponsors(st).offers.length > 0, 'town:wants': town(st).themes.length > 0 };
  return <>{PAGES.map(([h, l]) => <section key={h} className="f-sec"><h4>{h}</h4><div className="f-hub">{l.map(([id, name, icon]) => <button key={id} onClick={tap(() => go(id))}><Icon n={icon} /><span>{name}</span>{dot[id] && <u aria-label="Something new" />}</button>)}</div></section>)}{DEV_MODE && <section className="f-sec"><h4>Dev mode</h4><DevCard ctx={ctx} title={false} /></section>}</>;
}

export function Fresh({ ctx, open, setOpen, compact, touch, hintRef, ready, rotate, confirm }: { ctx: Ctx; open: Open | null; setOpen: (o: Open | null) => void; compact: boolean; touch: boolean; hintRef: RefObject<HTMLDivElement | null>; ready: boolean; rotate: () => void; confirm: () => void }) {
  const { sim, view, tool } = ctx, st = sim.st, busy = tool.kind !== 'select', cam = view.cam, lastCat = useRef('foryou');
  if (open?.id === 'build') lastCat.current = open.tab ?? lastCat.current;
  const done = () => { ctx.setTool({ kind: 'select' }); ctx.select(null); };
  const press = (id: SheetId) => { audio.play('click'); if (busy) done(); ctx.select(null); if (open?.id === id && !(id === 'gym' && open.tab) && !(busy && compact)) setOpen(null); else setOpen({ id, tab: id === 'build' ? lastCat.current : undefined }); };
  const dots: Partial<Record<SheetId, boolean>> = { team: st.staff.some((s) => s.quitWarning || (asks(st, s) && s.morale < 0.5)), gym: growReady(st) || st.contracts.some((c) => c.status === 'offer') || st.messages.some((m) => !m.read && m.kind !== 'info') };
  // one thing at a time: what's in your hand (phone), or the open sheet, or whoever you tapped
  let body: ReactNode = null, title = '', color = '#4a5a8a', icon = 'look', back: (() => void) | null = null, key = '', close = () => setOpen(null);
  if (open && !(busy && compact)) {
    color = COLOR[open.id]; icon = open.id; key = open.id + (open.id === 'build' ? '' : `${open.tab ?? ''}${open.n ?? ''}`); title = DOCK.find(([id]) => id === open.id)![1];
    if (open.id === 'build') body = <Shelf ctx={ctx} cat={open.tab ?? lastCat.current} setCat={(c) => setOpen({ id: 'build', tab: c })} />;
    else if (open.id === 'team') { title = 'Your team'; body = <div className="f-body"><Team ctx={ctx} tab={open.tab} /></div>; }
    else if (open.id === 'events') { title = 'Events and classes'; body = <div className="f-body"><Events ctx={ctx} tab={open.tab} /></div>; }
    else if (open.id === 'money') body = <div className="f-body"><Money ctx={ctx} tab={open.tab} /></div>;
    else if (!open.tab) { title = st.gymName; body = <div className="f-body"><Hub ctx={ctx} go={(t) => setOpen({ id: 'gym', tab: t })} /></div>; }
    else { const [p, sub] = open.tab.split(':'); title = pageName(open.tab); icon = PAGE_ICON[open.tab] ?? PAGE_ICON[p] ?? 'gym'; back = () => setOpen({ id: 'gym' }); body = <div className={`f-body f-old p-${p}`}><PanelBody key={open.tab} ctx={ctx} id={p as PanelId} tab={sub} /></div>; }
    if (open.id === 'build') close = () => { if (busy) done(); setOpen(null); };
  } else if (!busy && ctx.selection) {
    const s = ctx.selection; key = `sel${s.kind}${s.id}`; title = s.kind === 'agent' ? (sim.byId.get(s.id)?.kind === 'staff' ? 'On your team' : 'Climber') : s.kind === 'wall' ? 'Wall' : 'In your gym'; icon = s.kind === 'agent' ? 'team' : s.kind === 'wall' ? 'wall' : 'look';
    color = s.kind === 'agent' ? COLOR.team : s.kind === 'wall' ? COLOR.build : '#4a5a8a'; body = <Inspector ctx={ctx} />; close = () => ctx.select(null);
  }
  const wide = !!body && !compact;
  useEffect(() => { document.documentElement.style.setProperty('--f-sheet', wide ? '436px' : '0px'); return () => { document.documentElement.style.removeProperty('--f-sheet'); }; }, [wide]);
  // slide the view over so the gym stays in the clear part of the screen
  useEffect(() => {
    const H = innerHeight, W = innerWidth, side = W > H && H <= 480;
    const s = document.querySelector<HTMLElement>('.f-sheet, .f-wrap .msheet'), hand = compact ? document.querySelector<HTMLElement>('.f-place') : null;
    if (s && (!compact || side)) cam.setShift((s.offsetLeft + s.offsetWidth) / 2, 0);
    else { const cover = s ? H - s.offsetTop : hand && !side ? hand.offsetHeight : 0; cam.setShift(0, cover ? -Math.max(0, cover - 64) / 2 : 0); }
  });
  useEffect(() => () => cam.setShift(0, 0), [cam]);
  const head = <span className="f-head">{back ? <button aria-label="Back" onClick={tap(back)}><Glyph n="back" /></button> : null}<Icon n={icon} /><b>{title}</b></span>;
  const v = { ['--c' as string]: color };
  return <>
    <Top ctx={ctx} phone={compact} />
    {body && (compact ? <div key={key} className={`f-wrap ${open ? '' : 'sel'}`} style={v}><Sheet title={head} size={open ? 'mid' : 'auto'} onClose={() => { audio.play('click'); close(); }}>{body}</Sheet></div>
      : <aside key={key} className={`f-sheet ${open ? '' : 'sel'}`} style={v}><div className="bar">{head}<button className="f-x" aria-label="Close" onClick={tap(close)}><Glyph n="close" /></button></div>{body}</aside>)}
    <div className="f-foot">
      {busy && <Place ctx={ctx} touch={touch} hintRef={hintRef} ready={ready} rotate={rotate} confirm={confirm} done={done} />}
      {!(busy && touch) && <nav className="f-dock" aria-label="Main menu">{DOCK.map(([id, name, c]) => { const on = open?.id === id; return <button key={id} className={on ? 'on' : ''} aria-pressed={on} style={{ ['--c' as string]: c }} onClick={() => press(id)}><Icon n={id} /><span>{name}</span>{dots[id] && !on && <u aria-label="Something needs you" />}</button>; })}</nav>}
    </div>
    {!(compact && (body || busy)) && <div className="f-cam">
      <MapButton ctx={ctx} />
      <button aria-label="Show the whole gym" title="Show the whole gym" onClick={tap(() => view.frameHome())}><Glyph n="home" /></button>
      <button aria-label="Turn the view" title="Turn the view (Q and E)" onClick={tap(() => cam.turn(1))}><Glyph n="turn" /></button>
      {!touch && <><button aria-label="Zoom in" onClick={tap(() => cam.zoomBy(0.75))}><Glyph n="plus" /></button><button aria-label="Zoom out" onClick={tap(() => cam.zoomBy(1.33))}><Glyph n="minus" /></button></>}
    </div>}
  </>;
}
