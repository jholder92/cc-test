// The in-game screen: owns the Sim + GameView, the render loop, input tools,
// HUD overlays and management panels.
import { ACT_BY_ID } from '../content/acts';
import { useEffect, useRef, useState, useCallback } from 'react';
import type { GameMessage, GameState, Settings, ZoneType } from '../sim/types';
import { Sim } from '../sim/sim';
import { GameView, type Selection } from '../game/view';
import { RetroView } from '../retro/view';
import '../retro/retro.css';
import { OBJ_BY_ID } from '../content/objects';
import { WALL_BY_ID } from '../content/walls';
import { canPlaceObject, canPlaceWall, objWorldRect, isOwned, plotsW } from '../sim/layout';
import { wallFootprint } from '../climbing/wallFrame';
import * as A from '../sim/actions';
import { captureBlueprint, commitPlan, facingFor, myBlueprints, planBlueprint, planRow, planRun, planWall, saveBlueprints, type Plan } from '../sim/planning';
import { undo } from '../sim/undo';
import type { Blueprint } from '../content/blueprints';
import { saveGame, recordScenarioStars } from '../sim/save';
import { audio } from '../audio/audio';
import { handheld, watchPlay } from '../engine/device';
import { V3 } from '../util/math';
import { TopBar, CashBar, EventHud, Objectives, RadialMenu, MenuBar, Toasts, DilemmaModal, ToolHint, CameraPad, type PanelId } from './hud';
import { BuildDrawer } from './BuildDrawer';
import { Inspector } from './Inspector';
import { Panel } from './panels/Panel';
import { money } from './common';
import { MapPicker, Tannoy, WantsStrip, wantSvg } from './wants';
import { AwardsModal, ChallengeHud } from './panels/Town';
import { CrisisCard } from './CrisisCard';
import { disasterOn } from '../sim/disasters';
import { canLift, lift, putDown, shaky, shout } from '../sim/play';
import { addPhoto } from './album';
import { MoreSheet, PlaceBar, Sheet, StatusStrip, TabBar, ViewButtons, useCoarse, useCompact } from './mobile';

import { Fresh, openFor, type Open } from './fresh/Fresh';
import { News, addLine, worthALine, type Line } from './fresh/News';
import { catOfObject, catOfWalls } from './fresh/shelf-data';

export type Tool =
  | { kind: 'select' }
  | { kind: 'object'; type: string; rot: number; auto?: boolean }
  | { kind: 'wall'; type: string; rot: number; width: number; color: string; auto?: boolean }
  | { kind: 'blueprint'; bp: Blueprint; rot: number; auto?: boolean }
  | { kind: 'capture' }
  | { kind: 'zone'; zone: ZoneType }
  | { kind: 'partition'; mode: 'wall' | 'door' | 'window' | 'remove' }
  | { kind: 'expand' }
  | { kind: 'remove' }
  | { kind: 'carry'; id: number }
  | { kind: 'move'; id: number; rot: number; isWall: boolean; type: string; width?: number };

export interface Ctx {
  sim: Sim;
  view: GameView;
  tool: Tool;
  setTool: (t: Tool) => void;
  select: (s: Selection) => void;
  selection: Selection;
  openPanel: (p: PanelId | null, tab?: string) => void;
  toast: (kind: GameMessage['kind'], title: string, body?: string) => void;
  /** jump straight to placing something, or to the wall list */
  build: (what: { object?: string; walls?: string; cat?: string }) => void;
  undo: () => void;
  /** pick a person up */
  carry: (id: number) => void;
  duplicate: () => void;
  settings: Settings;
  setSettings: (s: Settings) => void;
  exit: () => void;
  load: (st: GameState) => void;
  tick: number;
}

const BUBBLES: Record<string, string> = { happy: '😊', angry: '😠', disgust: '🤢', hurt: '🤕', sad: '😞', thirsty: '💧', wait: '⏳', love: '🥰', question: '❓', alert: '❗' };

/** when the graphics were last taken away */
let lostAt = -1e9;

/** the gym as it's running, passed from one look to the other so that everybody stays where they are */
let handed: Sim | null = null;
export function GameScreen({ initial, settings, setSettings, onExit, onLoad, onLost, note, onNoted }: { initial: GameState; settings: Settings; setSettings: (s: Settings) => void; onExit: () => void; onLoad: (st: GameState) => void; onLost: (st: GameState, ease: boolean, same?: boolean) => void; note: string; onNoted: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const simRef = useRef<Sim | null>(null);
  const viewRef = useRef<GameView | null>(null);
  const playRef = useRef<ReturnType<typeof watchPlay> | null>(null);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [tool, setToolS] = useState<Tool>({ kind: 'select' });
  const toolRef = useRef(tool); toolRef.current = tool;
  const [selection, setSelection] = useState<Selection>(null);
  const [panel, setPanel] = useState<{ id: PanelId; tab?: string } | null>(null);
  const [drawer, setDrawer] = useState<'build' | 'walls' | 'zones' | null>(null);
  const [drawerCat, setDrawerCat] = useState<string | undefined>(undefined);
  const [toasts, setToasts] = useState<Line[]>([]), newsHeld = useRef(false);
  const [banner, setBanner] = useState<string | null>(null);
  const dragRef = useRef<{ x: number; z: number } | null>(null);
  const planRef = useRef<{ plan: Plan; label: string; rot: number } | null>(null);
  const compact = useCompact(), coarse = useCoarse(), byTouch = compact || coarse;
  const byTouchRef = useRef(byTouch); byTouchRef.current = byTouch;
  const [more, setMore] = useState(false);
  const fresh = settings.ui !== 'classic', freshRef = useRef(fresh); freshRef.current = fresh;
  const [open, setOpen] = useState<Open | null>(null); // the new menus: the one sheet that's showing
  const wasFresh = useRef(fresh);
  // swapping menus leaves you looking at the same setting in the other set
  useEffect(() => { if (wasFresh.current === fresh) return; wasFresh.current = fresh; setDrawer(null); setMore(false); setPanel(fresh ? null : { id: 'settings' }); setOpen(fresh ? { id: 'gym', tab: 'settings' } : null); }, [fresh]);
  const [armed, setArmed] = useState(false); // there's something valid to confirm
  // swapping between 3D and pixel art starts the picture again from exactly where the gym is
  const look = settings.look ?? '3d', wasLook = useRef(look);
  useEffect(() => { if (wasLook.current === look) return; wasLook.current = look; const s = simRef.current; if (s) { s.listeners.length = 0; handed = s; onLost(s.st, false, true); } }, [look]);
  const lastSpot = useRef<{ x: number; y: number } | null>(null);
  const tapRef = useRef<{ x: number; y: number; id: number; live: boolean } | null>(null);
  const settingsRef = useRef(settings); settingsRef.current = settings;

  const toast = useCallback((kind: GameMessage['kind'], title: string, body = '') => {
    setToasts((t) => addLine(t, { id: Math.random(), day: 0, minute: 0, kind, title, body, t: performance.now(), mine: true }));
  }, []);

  // ------------------------------------------------------------ boot
  useEffect(() => {
    let disposed = false;
    const sim = handed?.st === initial ? handed : new Sim(initial); handed = null;
    simRef.current = sim;
    const flat = settings.look === 'pixel', view = flat ? new RetroView() as unknown as GameView : new GameView();
    viewRef.current = view;
    (window as any).__sim = sim; (window as any).__view = view; (window as any).__pick = (s: Selection) => { setOpen(null); select(s); };
    sim.listeners.push({
      message: (m) => {
        if (!worthALine(m.kind, sim.paused ? 1 : sim.speed)) return;
        setToasts((t) => addLine(t, { ...m, t: performance.now() })); if (freshRef.current && settingsRef.current.newsFolded) return;
        audio.play(m.kind === 'milestone' ? 'milestone' : m.kind === 'good' ? 'good' : m.kind === 'bad' ? 'bad' : m.kind === 'warn' ? 'warn' : 'click');
      },
      sound: (k, x, z) => {
        const v = viewRef.current; if (!v?.cam || sim.speed > 8) return;
        const d = Math.hypot(v.cam.target.x - x, v.cam.target.z - z);
        if (k === 'build' || k === 'chime' || d < v.cam.radius * 0.8) audio.play(k);
      },
      dayEnd: (day) => {
        setBanner(`Day ${day + 1} complete`);
        setTimeout(() => setBanner(null), 3500);
        const s = sim.st;
        const stars = s.objectives.filter((o) => o.done).reduce((m, o) => Math.max(m, o.star), 0);
        if (stars && !s.cheated && !s.sandbox) recordScenarioStars(s.scenarioId, stars);
        if (settingsRef.current.autosave && !saveGame(s, 'auto') && !full) { full = true; toast('bad', 'Could not autosave', 'This browser’s storage is full. Delete an old save to make room.'); }
      },
    });
    let full = false; const canvas = canvasRef.current!; let hiddenAt = -1e9;
    const keep = () => { hiddenAt = performance.now(); if (settingsRef.current.autosave) saveGame(sim.st, 'auto'); };
    const watch = playRef.current = watchPlay(() => settingsRef.current.quality, keep);
    const lost = () => {
      if (disposed) return;
      // phones also take the graphics away from a page that has been in the background; that is no fault of the setting
      const idle = document.hidden || performance.now() - hiddenAt < 5000, again = performance.now() - lostAt < 20000; lostAt = performance.now();
      if (settingsRef.current.autosave) saveGame(sim.st, 'auto');
      if (again && settingsRef.current.quality === 'low') { setReady(false); setErr('This device ran out of graphics memory. Your gym is saved.'); return; }
      const go = () => { if (!disposed) onLost(sim.st, !idle); };
      if (document.hidden) document.addEventListener('visibilitychange', go, { once: true }); else go();
    };
    canvas.addEventListener('webglcontextlost', lost);
    view.init(canvas, sim, settings.renderer, settings.quality).then(async () => {
      if (disposed) { view.dispose(); return; }
      view.cam.edgeScroll = settings.edgeScroll;
      // with a finger, tools that work by tapping leave dragging free to move the view
      view.cam.leftDragPans = () => toolRef.current.kind === 'select' || (view.cam.touch && ['partition', 'expand', 'remove', 'carry'].includes(toolRef.current.kind));
      view.cam.scroll = settings.scroll ?? 'auto';
      view.cam.blockInput = () => document.activeElement instanceof HTMLInputElement;
      await view.warm();
      if (disposed) { view.dispose(); return; }
      let last = performance.now();
      let audioT = 0, shotN = 0, shotT = 0;
      view.onFrame = () => updateLabels(view, sim);
      view.engine.runRenderLoop(() => {
        const now = performance.now();
        const dt = Math.min(0.1, (now - last) / 1000); last = now;
        try { sim.update(dt); } catch (e) { console.error(e); }
        view.frame(dt); view.adapt(dt);
        for (const q of sim.pops) q.t += dt; if (sim.pops.length && sim.pops[0].t > 1.9) sim.pops = sim.pops.filter((q) => q.t <= 1.9);
        const s = sim.shot; if (s && s.n !== shotN) { if (shotN < 0) shotN = s.n; else if ((shotT += dt) > 1.1) { shotN = s.n; shotT = 0; try { addPhoto({ src: view.photo(s), title: s.title, gym: sim.st.gymName, day: sim.st.day }); audio.play('shutter'); } catch (e) { console.warn('photo', e); } } }
        audioT += dt;
        if (audioT > 0.5) { audioT = 0; audio.paused = sim.paused; audio.setOccupancy(sim.occupancyNow);
          const gig = sim.events.find((q) => q.act && q.playing), act = gig && ACT_BY_ID[gig.act!]; audio.setLive(act && !sim.paused && sim.speed <= 3 ? { act: act.id, song: act.songs.indexOf(gig.song!), title: gig.song!, quick: sim.speed > 1 } : null); }
      });
      setReady(true);
      if (note) { toast('info', 'Graphics turned down a step', note); onNoted(); }
    }).catch((e) => { console.error(e); setErr(String(e?.message ?? e)); });
    const iv = setInterval(() => setTick((t) => t + 1), 250);
    return () => { disposed = true; watch.stop(); canvas.removeEventListener('webglcontextlost', lost); clearInterval(iv); try { view.dispose(); } catch { /* not initialised */ } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (viewRef.current?.cam) { viewRef.current.cam.edgeScroll = settings.edgeScroll; viewRef.current.cam.scroll = settings.scroll ?? 'auto'; } if (viewRef.current?.rig && viewRef.current.quality !== settings.quality) { if (handheld && settings.autosave && simRef.current) saveGame(simRef.current.st, 'auto'); playRef.current?.mark(); viewRef.current.setQuality(settings.quality); } }, [settings.edgeScroll, settings.quality, settings.scroll]);

  // ------------------------------------------------------------ 3D labels
  const labelPool = useRef<HTMLDivElement[]>([]);
  const born = useRef(new Map<number, number>());
  function updateLabels(view: GameView, sim: Sim) {
    const root = labelsRef.current; if (!root) return;
    let n = 0, cheers = 0;
    const get = () => {
      let el = labelPool.current[n];
      if (!el) { el = document.createElement('div'); root.appendChild(el); labelPool.current.push(el); }
      n++; el.style.display = ''; el.style.opacity = ''; if (el.onclick) { el.onclick = null; el.style.pointerEvents = 'none'; el.removeAttribute('role'); } return el;
    };
    const close = view.cam.radius < 45, mid = view.cam.radius < 95;
    const sel = view.selection;
    const p = new V3(), names: { x: number; y: number; w: number }[] = [];
    for (const [id, v] of view.views) {
      const a = sim.byId.get(id);
      if (!a || !v.root.isEnabled()) continue;
      const isSel = sel?.kind === 'agent' && sel.id === id;
      const pal = !!(a.ai as { person?: { friend?: string } }).person?.friend, named = pal || !!a.guest || !!a.star || sim.events.some((e) => e.star === id && ['final', 'race', 'podium'].includes(e.phase));
      const want = !isSel && !named && a.want && mid ? a.want : null;
      if (sim.speed <= 3 && cheers < 4 && shaky(a)) {
        v.headWorld(p); const q = view.screenPos(p.x, p.y + 0.35, p.z); if (!q.visible) continue; cheers++;
        const b = get(); delete b.dataset.want; b.className = 'cheerbtn'; b.textContent = 'Cheer!'; b.setAttribute('role', 'button'); b.style.pointerEvents = 'auto'; b.onclick = () => shout(sim, a); b.style.left = `${q.x}px`; b.style.top = `${q.y}px`; continue;
      }
      if (!isSel && !named && !want && !(a.bubble && close)) continue;
      v.pelvisWorld(p);
      const sp = view.screenPos(p.x, p.y + (a.star ? 1.35 : 1.05), p.z);
      if (!sp.visible) continue;
      const el = get();
      if (isSel || named) {
        const name = a.kind === 'staff' ? sim.st.staff.find((s) => s.id === a.staffId)?.name : sim.persons.get(a.personId)?.name;
        el.className = pal ? 'label3d pal' : a.guest ? 'label3d guest' : named && !isSel ? 'label3d star' : 'label3d';
        el.textContent = `${a.bubble ? BUBBLES[a.bubble] + ' ' : ''}${name ?? ''}`;
        // people stood close together: one name above the next, never across it
        const w = el.textContent.length * 3.8 + 12; for (let k = 0; k < 6; k++) { const o = names.find((q) => Math.abs(q.x - sp.x) < q.w + w && Math.abs(q.y - sp.y) < 22); if (!o) break; sp.y = o.y - 23; }
        names.push({ x: sp.x, y: sp.y, w });
      } else if (want) {
        const grow = Math.min(1, (performance.now() - (born.current.get(id) ?? (born.current.set(id, performance.now()), performance.now()))) / 220);
        if (el.dataset.want !== want) { el.innerHTML = wantSvg(want); }
        el.dataset.want = want; el.className = 'want3d'; el.style.setProperty('--k', String((0.6 + 0.4 * grow) * Math.max(0.72, Math.min(1.12, 34 / view.cam.radius)) * ((a.wantT ?? 1) < 0.25 ? Math.max(0.2, (a.wantT ?? 0) * 4) : 1)));
      } else { el.className = 'bubble3d'; el.textContent = BUBBLES[a.bubble!] ?? '💭'; }
      if (!want) { if (el.dataset.want) delete el.dataset.want; born.current.delete(id); }
      el.style.left = `${sp.x}px`; el.style.top = `${sp.y}px`;
      if (n > 40) break;
    }
    for (const q of sim.pops) {
      const sp = view.screenPos(q.x, q.y + q.t * 0.35, q.z); if (!sp.visible) continue; const el = get(); delete el.dataset.want;
      el.className = q.big ? 'pop3d big' : 'pop3d'; el.textContent = q.text; el.style.left = `${sp.x}px`; el.style.top = `${sp.y}px`; el.style.opacity = String(Math.min(1, q.t * 9, (1.9 - q.t) * 2.5));
    }
    for (let i = n; i < labelPool.current.length; i++) labelPool.current[i].style.display = 'none';
  }

  // ------------------------------------------------------------ tools
  const setTool = useCallback((t: Tool) => {
    // whatever happens next, nobody gets left in mid air
    const was = toolRef.current, s = simRef.current; if (was.kind === 'carry' && s && !(t.kind === 'carry' && t.id === was.id)) { const a = s.byId.get(was.id); if (a?.held) putDown(s, a, a.held.ox, a.held.oz); }
    toolRef.current = t;
    setToolS(t);
    const view = viewRef.current; if (!view) return;
    view.ghost = null; view.plan = null; view.rectPreview = null; planRef.current = null; dragRef.current = null;
    view.overlayMode = t.kind === 'zone' ? 'zones' : t.kind === 'expand' ? 'plots' : 'none';
    if (tipRef.current) tipRef.current.style.display = 'none';
  }, []);

  const select = useCallback((s: Selection) => {
    setSelection(s);
    if (viewRef.current) { viewRef.current.selection = s; if (!s) viewRef.current.cam.follow = null; }
  }, []);

  const showTip = (sx: number, sy: number, text: string | null, bad = false) => {
    const el = tipRef.current; if (!el) return;
    if (byTouchRef.current) { el.textContent = text ?? ''; el.classList.toggle('bad', bad); return; }
    if (!text) { el.style.display = 'none'; return; }
    el.style.display = ''; el.style.left = `${sx}px`; el.style.top = `${sy}px`;
    el.textContent = text; el.style.color = bad ? '#ff9b9b' : '';
  };

  /** Footprint origin so that the pointer sits at the centre of the footprint. */
  const originFor = (px: number, pz: number, w: number, d: number, rot: number) => {
    const r = objWorldRect({ x: 0, z: 0, rot }, { w, d });
    return { x: Math.round(px - (r.x0 + r.x1) / 2), z: Math.round(pz - (r.z0 + r.z1) / 2) };
  };

  const onMove = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    if (e.pointerType !== 'touch') { preview(sx, sy); return; }
    // ---------- one finger with a tool: things follow it, held a little above so you can see them
    const view = viewRef.current, t = toolRef.current, q = tapRef.current;
    if (!view || !q || q.id !== e.pointerId || !q.live) return;
    if (['select', 'partition', 'expand', 'remove'].includes(t.kind)) return;
    if (Math.hypot(e.clientX - q.x, e.clientY - q.y) < 9 && !lastSpot.current) return;
    if (t.kind === 'wall' && !dragRef.current && Math.hypot(e.clientX - q.x, e.clientY - q.y) > 24) { const g = view.groundAt(q.x - rect.left, q.y - rect.top); if (g) dragRef.current = { x: g.x, z: g.z }; }
    const lift = t.kind === 'object' || t.kind === 'blueprint' || t.kind === 'move' ? 64 : 0;
    lastSpot.current = { x: sx, y: sy - lift };
    preview(sx, sy - lift);
  };

  const preview = (sx: number, sy: number) => {
    const view = viewRef.current, sim = simRef.current; if (!view || !sim || !ready) return;
    const g = view.groundAt(sx, sy);
    const t = toolRef.current;
    if (!g) return;
    const st = sim.st;
    if (t.kind === 'object' || t.kind === 'wall' || t.kind === 'blueprint') {
      // pieces turn their back to the nearest outer wall until you rotate them yourself
      const reach = t.kind === 'blueprint' ? Math.ceil(t.bp.d / 2) + 2 : t.kind === 'wall' ? 5 : 1;
      const rot = t.auto === false ? t.rot : dragRef.current && planRef.current ? planRef.current.rot : facingFor(st, Math.floor(g.x), Math.floor(g.z), reach) ?? t.rot;
      const from = dragRef.current;
      let plan: Plan, name: string, extra = '';
      if (t.kind === 'blueprint') { plan = planBlueprint(sim, t.bp, g.x, g.z, rot); name = t.bp.name; }
      else if (t.kind === 'object') { plan = planRow(sim, t.type, rot, from ?? g, g); name = OBJ_BY_ID[t.type].name; if (plan.items.length > 1) extra = ` × ${plan.items.length}`; }
      else if (from && Math.hypot(g.x - from.x, g.z - from.z) > 1.2) {
        plan = planRun(sim, t.type, t.color, from, g, t.auto === false && t.rot % 2 === 1);
        name = WALL_BY_ID[t.type].name; extra = ` · ${plan.items.reduce((m, i) => m + i.width!, 0)} m`;
      } else { plan = planWall(sim, t.type, t.color, t.width, rot, g.x, g.z); name = WALL_BY_ID[t.type].name; extra = ` · ${t.width} m`; }
      planRef.current = { plan, label: name, rot };
      view.plan = plan;
      setArmed(plan.ok && sim.canAfford(plan.cost));
      const poor = !sim.canAfford(plan.cost);
      showTip(sx, sy, plan.ok ? `${name}${extra} · ${money(plan.cost)}${poor ? ' (not enough money)' : ''}` : plan.reason ?? 'Blocked', !plan.ok || poor);
    } else if (t.kind === 'capture') {
      const cx = Math.floor(g.x), cz = Math.floor(g.z), q = dragRef.current ?? { x: cx, z: cz };
      view.rectPreview = { x0: Math.min(q.x, cx), z0: Math.min(q.z, cz), x1: Math.max(q.x, cx) + 1, z1: Math.max(q.z, cz) + 1, ok: true };
      showTip(sx, sy, dragRef.current ? 'Release to save this area' : 'Drag a box round what you want to copy');
    } else if (t.kind === 'move') {
      let w: number, d: number;
      if (t.isWall) { w = t.width!; d = wallFootprint(t.type, t.width!).d; } else { w = OBJ_BY_ID[t.type].w; d = OBJ_BY_ID[t.type].d; }
      const o = originFor(g.x, g.z, w, d, t.rot);
      view.ghost = { kind: t.isWall ? 'wall' : 'object', type: t.type, x: o.x, z: o.z, rot: t.rot, width: t.width, moveId: t.id };
      const c = t.isWall ? canPlaceWall(st, t.type, o.x, o.z, t.rot, t.width!, t.id) : canPlaceObject(st, t.type, o.x, o.z, t.rot, t.id);
      const it = t.isWall ? sim.wall(t.id) : st.objects.find((q) => q.id === t.id), cost = it ? A.moveCost(sim, it) : 0, poor = cost > 0 && !sim.canAfford(cost);
      setArmed(c.ok && !poor);
      showTip(sx, sy, c.ok ? `Move here · ${cost ? money(cost) : 'free'}${poor ? ' (not enough money)' : ''}` : c.reason ?? 'Blocked', !c.ok || poor);
    } else if (t.kind === 'zone') {
      const cx = Math.floor(g.x), cz = Math.floor(g.z);
      const s = dragRef.current ?? { x: cx, z: cz };
      const x0 = Math.min(s.x, cx), x1 = Math.max(s.x, cx) + 1, z0 = Math.min(s.z, cz), z1 = Math.max(s.z, cz) + 1;
      view.rectPreview = { x0, z0, x1, z1, ok: isOwned(st, cx, cz) };
      const n = (x1 - x0) * (z1 - z0), zc = A.zoneCost(st, t.zone, x0, z0, x1 - 1, z1 - 1), zp = !!dragRef.current && zc > 0 && !sim.canAfford(zc);
      showTip(sx, sy, dragRef.current ? `${n} m² · ${money(zc)}${zp ? ' (not enough money)' : ''}` : 'Drag to paint', zp);
    } else if (t.kind === 'partition') {
      const e2 = nearestEdge(g.x, g.z);
      view.rectPreview = e2.dir === 0 ? { x0: e2.x, x1: e2.x + 1, z0: e2.z - 0.06, z1: e2.z + 0.06, ok: true, h: 2.4 } : { x0: e2.x - 0.06, x1: e2.x + 0.06, z0: e2.z, z1: e2.z + 1, ok: true, h: 2.4 };
      const cost = t.mode === 'window' ? 160 : t.mode === 'door' ? 220 : t.mode === 'wall' ? 90 : 0;
      showTip(sx, sy, `${t.mode === 'remove' ? 'Remove partition' : `${t.mode[0].toUpperCase() + t.mode.slice(1)} · ${money(cost)}`}`, false);
    } else if (t.kind === 'expand') {
      const ps = st.lot.plotSize;
      const px = Math.floor(g.x / ps), pz = Math.floor(g.z / ps);
      if (px < 0 || pz < 0 || px >= plotsW(st) || pz >= Math.floor(st.lot.h / ps)) { view.rectPreview = null; showTip(sx, sy, null); return; }
      const i = pz * plotsW(st) + px;
      const owned = st.lot.owned[i];
      view.rectPreview = { x0: px * ps, z0: pz * ps, x1: (px + 1) * ps, z1: (pz + 1) * ps, ok: !owned && !st.lot.locked[i] };
      showTip(sx, sy, owned ? 'Already yours' : st.lot.locked[i] ? 'Not for sale' : `Buy plot · ${money(st.lot.plotCost[i])} · ${ps * ps} m²`, !!st.lot.locked[i]);
    } else if (t.kind === 'carry') {
      const a = sim.byId.get(t.id); if (!a?.held) { setTool({ kind: 'select' }); return; }
      a.held.x = g.x; a.held.z = g.z; showTip(sx, sy, null);
    } else if (t.kind === 'remove') {
      const p = view.pick(sx, sy);
      if (p && p.kind !== 'agent') {
        view.selection = p;
        const o = p.kind === 'object' ? st.objects.find((x) => x.id === p.id) : null;
        const w = p.kind === 'wall' ? sim.wall(p.id) : null;
        const refund = o ? A.refundOf(sim, o) : w ? A.refundOf(sim, w) : 0;
        showTip(sx, sy, `Remove ${o ? OBJ_BY_ID[o.type].name : w ? WALL_BY_ID[w.type].name : ''} · refund ${money(refund)}`, true);
      } else { view.selection = null; showTip(sx, sy, 'Click an object or wall to remove it'); }
    } else {
      view.hover = g;
      showTip(sx, sy, null);
    }
  };

  const nearestEdge = (x: number, z: number) => {
    const fx = x - Math.floor(x), fz = z - Math.floor(z);
    const dz = Math.min(fz, 1 - fz), dx = Math.min(fx, 1 - fx);
    if (dz < dx) return { dir: 0 as const, x: Math.floor(x), z: Math.round(z) };
    return { dir: 1 as const, x: Math.round(x), z: Math.floor(z) };
  };

  const fail = (r: A.Result | { ok: boolean; reason?: string }) => { if (!r.ok) { toast('bad', r.reason ?? 'Not possible'); audio.play('bad'); } return r.ok; };

  const onDown = (e: React.PointerEvent) => {
    audio.start();
    if (e.button !== 0) return;
    const view = viewRef.current, sim = simRef.current; if (!view || !sim) return;
    if (e.pointerType === 'touch') {
      // a second finger means moving the view, so whatever the first one began is dropped
      if (tapRef.current && tapRef.current.id !== e.pointerId) { tapRef.current.live = false; dragRef.current = null; return; }
      tapRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId, live: true };
      const k = toolRef.current.kind;
      if (k === 'zone' || k === 'capture') { const r = canvasRef.current!.getBoundingClientRect(), g = view.groundAt(e.clientX - r.left, e.clientY - r.top); if (g) dragRef.current = { x: Math.floor(g.x), z: Math.floor(g.z) }; }
      return;
    }
    const rect = canvasRef.current!.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    act(sx, sy, e);
  };

  /** use the current tool at a point on screen */
  const act = (sx: number, sy: number, e?: React.PointerEvent) => {
    const view = viewRef.current!, sim = simRef.current!;
    const t = toolRef.current;
    const g = view.groundAt(sx, sy);
    if (t.kind === 'select') return; // selection happens on pointer-up, so left-drag can pan
    if (!g) return;
    if (t.kind === 'carry') { const a = sim.byId.get(t.id); if (a?.held) { putDown(sim, a, g.x, g.z); audio.play('flop'); } setTool({ kind: 'select' }); return; }
    if (t.kind === 'object' || t.kind === 'wall') {
      dragRef.current = { x: g.x, z: g.z };
      (e?.target as HTMLElement | undefined)?.setPointerCapture(e!.pointerId);
      preview(sx, sy);
    } else if (t.kind === 'blueprint') {
      preview(sx, sy); build();
    } else if (t.kind === 'capture') {
      dragRef.current = { x: Math.floor(g.x), z: Math.floor(g.z) };
      (e?.target as HTMLElement | undefined)?.setPointerCapture(e!.pointerId);
    } else if (t.kind === 'move' && view.ghost) {
      const gh = view.ghost;
      if (fail(A.moveThing(sim, t.id, gh.x, gh.z, t.rot))) { audio.play('build'); setTool({ kind: 'select' }); select({ kind: t.isWall ? 'wall' : 'object', id: t.id }); }
    } else if (t.kind === 'zone') {
      dragRef.current = { x: Math.floor(g.x), z: Math.floor(g.z) };
      (e?.target as HTMLElement | undefined)?.setPointerCapture(e!.pointerId);
    } else if (t.kind === 'partition') {
      const ed = nearestEdge(g.x, g.z);
      if (fail(A.cyclePartition(sim, ed.x, ed.z, ed.dir, t.mode))) audio.play('build');
    } else if (t.kind === 'expand') {
      const ps = sim.st.lot.plotSize;
      if (fail(A.buyPlot(sim, Math.floor(g.x / ps), Math.floor(g.z / ps)))) audio.play('cash');
    } else if (t.kind === 'remove') {
      const p = view.pick(sx, sy);
      if (p && p.kind !== 'agent') { if (fail(A.removeThing(sim, p.id))) { audio.play('thud'); view.selection = null; select(null); } }
    }
  };

  /** buy whatever is being previewed */
  const build = () => {
    const sim = simRef.current, q = planRef.current; if (!sim || !q) return;
    const r = commitPlan(sim, q.plan, q.label);
    const view = viewRef.current;
    if (r.ok && view) { view.plan = null; view.rectPreview = null; planRef.current = null; setArmed(false); showTip(0, 0, byTouchRef.current ? 'Built. Tap to place another' : null); }
    if (fail(r) && q.plan.items.some((i) => i.kind === 'wall')) {
      const n = q.plan.items.filter((i) => i.kind === 'wall').length;
      toast('good', `${q.label} built`, n ? 'Routes are set and ready to climb.' : '');
    }
  };

  const onUp = (e: React.PointerEvent) => {
    const view = viewRef.current, sim = simRef.current; if (!view || !sim) return;
    const t = toolRef.current;
    if (e.pointerType === 'touch') {
      const q = tapRef.current; if (!q || q.id !== e.pointerId) return;
      tapRef.current = null;
      const rect = canvasRef.current!.getBoundingClientRect(), sx = e.clientX - rect.left, sy = e.clientY - rect.top;
      const tapped = q.live && Math.hypot(e.clientX - q.x, e.clientY - q.y) < 10;
      if (!q.live) return;
      if (t.kind === 'object' || t.kind === 'blueprint' || t.kind === 'move' || t.kind === 'wall') {
        if (tapped) { dragRef.current = null; lastSpot.current = { x: sx, y: sy }; preview(sx, sy); }
        dragRef.current = null; // stays where it is until Build is pressed
        return;
      }
      if (tapped && ['partition', 'expand', 'carry'].includes(t.kind)) { act(sx, sy); if (t.kind !== 'carry') preview(sx, sy); return; }
      if (tapped && t.kind === 'remove') { preview(sx, sy); setArmed(!!view.selection && view.selection.kind !== 'agent'); return; }
    }
    if (t.kind === 'select' && e.button === 0 && view.cam.lastDragDist < 6) {
      const rect = canvasRef.current!.getBoundingClientRect();
      if (view.toys.poke(sim, e.clientX - rect.left, e.clientY - rect.top, (x, y, z) => view.screenPos(x, y, z), e.pointerType === 'touch')) return;
      const p = view.pick(e.clientX - rect.left, e.clientY - rect.top);
      if (freshRef.current && (p || compact)) setOpen(null); // what you tapped takes the sheet's place
      select(p);
      if (p) audio.play('click');
      return;
    }
    if ((t.kind === 'object' || t.kind === 'wall') && dragRef.current && e.button === 0) { onMove(e); dragRef.current = null; build(); return; }
    if (t.kind === 'capture' && dragRef.current && e.button === 0) {
      const r = view.rectPreview; dragRef.current = null;
      const mine = myBlueprints(), b = r && captureBlueprint(sim, r.x0, r.z0, r.x1, r.z1, `My room ${mine.length + 1}`);
      if (!b) { toast('warn', 'Nothing to save there', 'Drag a box that fully covers at least one wall or item.'); return; }
      saveBlueprints([b, ...mine]); audio.play('good');
      toast('good', `Saved “${b.name}”`, freshRef.current ? 'It’s in Build, under Building. Place a copy wherever you like.' : 'Find it under My blueprints. Click anywhere to place a copy.');
      if (freshRef.current) setOpen({ id: 'build', tab: 'frame' }); else { setDrawer('build'); setDrawerCat('My blueprints'); } setTool({ kind: 'blueprint', bp: b, rot: 0, auto: true });
      return;
    }
    if (t.kind === 'zone' && dragRef.current && e.button === 0) {
      const rect = canvasRef.current!.getBoundingClientRect();
      const g = view.groundAt(e.clientX - rect.left, e.clientY - rect.top);
      const s = dragRef.current; dragRef.current = null;
      if (g && fail(A.paintZone(sim, t.zone, s.x, s.z, Math.floor(g.x), Math.floor(g.z)))) audio.play('build');
    }
  };

  const carry = useCallback((id: number) => {
    const sim = simRef.current, view = viewRef.current, a = sim?.byId.get(id); if (!sim || !view || !a) return;
    const no = canLift(sim, a); if (no) { toast('info', no); audio.play('bad'); return; }
    select(null); setPanel(null); setDrawer(null); setOpen(null); view.cam.follow = null; lift(sim, a); setTool({ kind: 'carry', id });
  }, []);
  /** shout for whoever is closest to the middle of the view */
  const cheerNearest = () => {
    const sim = simRef.current, view = viewRef.current; if (!sim || !view) return; const c = view.cam.target;
    const a = sim.agents.filter(shaky).sort((p, q) => Math.hypot(p.x - c.x, p.z - c.z) - Math.hypot(q.x - c.x, q.z - c.z))[0]; if (a) shout(sim, a);
  };
  const undoLast = useCallback(() => {
    const sim = simRef.current; if (!sim) return;
    const r = undo(sim);
    if (r.ok) { audio.play('click'); toast('info', `Undone: ${r.label}`); select(null); } else toast('info', r.reason ?? 'Nothing to undo');
  }, []);
  /** pick up a copy of the selected thing */
  const duplicate = useCallback(() => {
    const sim = simRef.current, s = viewRef.current?.selection; if (!sim || !s) return;
    if (s.kind === 'object') { const o = sim.st.objects.find((x) => x.id === s.id); if (o) setTool({ kind: 'object', type: o.type, rot: o.rot, auto: true }); }
    if (s.kind === 'wall') { const w = sim.wall(s.id); if (w) setTool({ kind: 'wall', type: w.type, rot: w.rot, width: w.width, color: w.color, auto: true }); }
  }, []);

  const rotateTool = useCallback((back = false) => {
    const t = toolRef.current;
    if (t.kind !== 'object' && t.kind !== 'wall' && t.kind !== 'move' && t.kind !== 'blueprint') return;
    const cur = t.kind !== 'move' && t.auto !== false ? planRef.current?.rot ?? t.rot : t.rot;
    const keep = lastSpot.current;
    setTool({ ...t, rot: (cur + (back ? 3 : 1)) % 4, auto: false } as Tool);
    lastSpot.current = keep;
  }, [setTool]);
  const confirm = () => {
    const sim = simRef.current, view = viewRef.current; if (!sim || !view) return;
    if (tool.kind === 'move' && view.ghost) {
      const gh = view.ghost, id = tool.id, isWall = tool.isWall;
      if (fail(A.moveThing(sim, id, gh.x, gh.z, tool.rot))) { audio.play('build'); setTool({ kind: 'select' }); select({ kind: isWall ? 'wall' : 'object', id }); }
    } else if (tool.kind === 'remove') {
      const p = view.selection;
      if (p && p.kind !== 'agent' && fail(A.removeThing(sim, p.id))) { audio.play('thud'); view.selection = null; select(null); setArmed(false); showTip(0, 0, 'Removed'); }
    } else build();
  };
  // on a touchscreen a new tool starts in the middle of the view, and changing it redraws the preview in place
  useEffect(() => {
    if (!byTouch) return;
    if (tool.kind === 'select') { lastSpot.current = null; setArmed(false); return; }
    const c = canvasRef.current; if (!c) return;
    if (tool.kind === 'object' || tool.kind === 'wall' || tool.kind === 'blueprint' || tool.kind === 'move') {
      lastSpot.current ??= { x: c.clientWidth / 2, y: c.clientHeight * 0.46 };
      const s = lastSpot.current; const id = requestAnimationFrame(() => preview(s.x, s.y));
      return () => cancelAnimationFrame(id);
    }
    setArmed(false); showTip(0, 0, null);
  }, [tool, byTouch]);

  // ------------------------------------------------------------ keyboard
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const sim = simRef.current; if (!sim) return;
      const t = toolRef.current;
      if (e.key === ' ') { e.preventDefault(); sim.paused = !sim.paused; setTick((x) => x + 1); }
      else if (['1', '2', '3', '4'].includes(e.key)) { sim.paused = false; sim.speed = [1, 3, 8, 20][+e.key - 1]; setTick((x) => x + 1); }
      else if (e.key === 'Escape') { if (t.kind !== 'select') setTool({ kind: 'select' }); else if (open) setOpen(null); else if (panel) setPanel(null); else select(null); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undoLast(); }
      else if (e.key.toLowerCase() === 'r' && (t.kind === 'object' || t.kind === 'wall' || t.kind === 'move' || t.kind === 'blueprint')) {
        rotateTool(e.shiftKey);
      } else if (e.key.toLowerCase() === 'c' && !e.ctrlKey && !e.metaKey && selection && selection.kind !== 'agent') duplicate();
      else if (e.key.toLowerCase() === 'c' && !e.ctrlKey && !e.metaKey) cheerNearest();
      else if (t.kind === 'wall' && (e.key === '[' || e.key === ']')) {
        const def = WALL_BY_ID[t.type];
        setTool({ ...t, width: Math.max(def.minW, Math.min(def.maxW, t.width + (e.key === ']' ? 1 : -1))) });
      } else if (e.key === 'Delete' && selection && selection.kind !== 'agent') { if (fail(A.removeThing(sim, selection.id))) select(null); }
    };
    window.addEventListener('keydown', kd);
    return () => window.removeEventListener('keydown', kd);
  });

  // retire old toasts
  useEffect(() => { const now = performance.now(), old = (t: Line) => now - t.t > (t.mine ? 4000 : 8000) && !(newsHeld.current && !t.mine); if (toasts.some(old)) setToasts((ts) => ts.filter((t) => !old(t))); }, [tick, toasts]);

  const sim = simRef.current, view = viewRef.current;
  const ctx: Ctx | null = sim && view && ready ? {
    sim, view, tool, setTool, selection,
    select: (s) => { if (s) setOpen(null); if (compact && s) { setPanel(null); setDrawer(null); setMore(false); } select(s); }, tick, settings, setSettings, toast, undo: undoLast, carry, duplicate,
    openPanel: (p, tab) => { if (fresh) { if (toolRef.current.kind !== 'select') setTool({ kind: 'select' }); if (p) select(null); setOpen(p ? { ...openFor(p, tab), n: Math.random() } : null); return; } if (tab?.startsWith('hire') || p !== 'town' && p !== 'grow') tab = undefined; setMore(false); if (compact) setDrawer(null); setPanel(p ? { id: p, tab } : null); },
    build: ({ object, walls, cat }) => { if (fresh) { select(null); setOpen({ id: 'build', tab: cat ?? (object ? catOfObject(object) : catOfWalls(walls ?? '')) }); setTool(object && !cat ? { kind: 'object', type: object, rot: 0, auto: true } : { kind: 'select' }); return; } setMore(false); setPanel(null); select(null); if (object) { if (compact) setDrawer(null); else { setDrawerCat(OBJ_BY_ID[object].cat); setDrawer('build'); } setTool({ kind: 'object', type: object, rot: 0, auto: true }); } else { setDrawerCat(walls); setDrawer('walls'); } },
    exit: () => { if (settings.autosave) saveGame(sim.st, 'auto'); onExit(); },
    load: onLoad,
  } : null;

  return (
    <div className={`game ${look === 'pixel' ? 'pixel' : ''} ${fresh ? 'fresh' : 'classic'} ${compact ? 'compact' : ''} ${byTouch ? 'touch' : ''}`}>
      <canvas ref={canvasRef} className="main" onPointerMove={onMove} onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { tapRef.current = null; dragRef.current = null; }} onPointerLeave={(e) => { if (e.pointerType !== 'touch') showTip(0, 0, null); }} />
      <div className="hud" style={{ pointerEvents: 'none' }}>
        <div ref={labelsRef} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} />
        {!byTouch && <div ref={tipRef} className="cursor-tip" style={{ display: 'none' }} />}
        {ctx && fresh && <Fresh ctx={ctx} open={open} setOpen={setOpen} compact={compact} touch={byTouch} hintRef={tipRef} ready={armed} rotate={() => rotateTool()} confirm={confirm} />}
        {ctx && !fresh && compact && <>
          <StatusStrip ctx={ctx} />
          {tool.kind === 'select' && !drawer && !panel && !more && <ViewButtons ctx={ctx} />}
          {tool.kind === 'select' && drawer && <Sheet onClose={() => setDrawer(null)}><BuildDrawer key={drawer + (drawerCat ?? '')} ctx={ctx} mode={drawer} initialCat={drawerCat} close={() => setDrawer(null)} /></Sheet>}
          {tool.kind === 'select' && !drawer && !panel && !more && selection && <Sheet size="auto" onClose={() => select(null)}><Inspector ctx={ctx} /></Sheet>}
          {panel && <Sheet key={panel.id} onClose={() => setPanel(null)}><Panel ctx={ctx} id={panel.id} tab={panel.tab} close={() => setPanel(null)} /></Sheet>}
          {more && <Sheet size="auto" title="Manage" onClose={() => setMore(false)}><MoreSheet ctx={ctx} open={(p) => { setMore(false); setPanel({ id: p }); }} tool={(t) => { setMore(false); setDrawer(null); select(null); setTool(t); }} layout={() => { setMore(false); setDrawerCat(undefined); setDrawer('zones'); }} /></Sheet>}
          {tool.kind === 'select' && <TabBar ctx={ctx} active={more ? 'more' : drawer === 'build' ? 'build' : drawer === 'walls' ? 'walls' : panel?.id === 'routes' ? 'routes' : panel?.id === 'staff' ? 'staff' : panel || drawer ? 'more' : null} go={(id) => {
            const was = id === 'more' ? more : id === 'build' || id === 'walls' ? drawer === id : panel?.id === id;
            setMore(false); setPanel(null); setDrawer(null); select(null);
            if (was) return;
            if (id === 'more') setMore(true); else if (id === 'build' || id === 'walls') { setDrawerCat(undefined); setDrawer(id); } else setPanel({ id });
          }} />}
        </>}
        {ctx && !fresh && byTouch && <PlaceBar ctx={ctx} hintRef={tipRef} ready={armed} rotate={() => rotateTool()} confirm={confirm} cancel={() => { setTool({ kind: 'select' }); select(null); }} />}
        {ctx && !fresh && !compact && <>
          <TopBar ctx={ctx} />
          <CashBar ctx={ctx} />
          <EventHud ctx={ctx} />
          <WantsStrip ctx={ctx} />
          {!selection && !drawer && <ChallengeHud ctx={ctx} />}
          {!panel && <Objectives ctx={ctx} />}
          <RadialMenu ctx={ctx} drawer={drawer === 'walls' ? 'walls:' + (drawerCat ?? 'Bouldering') : drawer} panel={panel?.id ?? null}
            setDrawer={(d, cat) => { setDrawer(d); setDrawerCat(cat); if (d) setPanel(null); }}
            setPanel={(p) => { setPanel(p ? { id: p } : null); if (p) setDrawer(null); }} />
          <MenuBar ctx={ctx} panel={panel?.id ?? null} setPanel={(p) => { setPanel(p ? { id: p } : null); if (p) setDrawer(null); }} />
          {drawer && <BuildDrawer key={drawer + (drawerCat ?? '')} ctx={ctx} mode={drawer} initialCat={drawerCat} close={() => { setDrawer(null); setTool({ kind: 'select' }); }} />}
          {!drawer && selection && <Inspector ctx={ctx} />}
          {panel && <Panel ctx={ctx} id={panel.id} tab={panel.tab} close={() => setPanel(null)} />}
          {!byTouch && <ToolHint ctx={ctx} />}
          <CameraPad ctx={ctx} />
          <MapPicker ctx={ctx} />
        </>}
        {ctx && <>
          {fresh && !compact && <News ctx={ctx} lines={toasts} hold={(on) => { newsHeld.current = on; }} dismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))} sheet={!!open || (tool.kind === 'select' && !!selection)} />}
          <Toasts toasts={fresh && !compact ? toasts.filter((t) => t.mine) : toasts} dismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))} ctx={ctx} />
          <Tannoy ctx={ctx} />
          <CrisisCard ctx={ctx} hide={compact && (!!open || !!panel || !!drawer || more || !!selection || tool.kind !== 'select')} />
          {!sim!.crisis && !disasterOn(sim!) && <DilemmaModal ctx={ctx} />}
          {!sim!.st.dilemmas.length && !sim!.crisis && !disasterOn(sim!) && <AwardsModal ctx={ctx} />}
          {banner && <div className="daybanner">{banner}</div>}
        </>}
      </div>
      {!ready && <div className="loading">{err ? <><b>Could not start the 3D renderer</b><span className="muted">{err}</span><button className="btn" onClick={onExit}>Back to menu</button></> : <><div className="spinner" /><span className="muted">Building your gym…</span></>}</div>}
    </div>
  );
}
