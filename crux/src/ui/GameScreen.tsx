// The in-game screen: owns the Sim + GameView, the render loop, input tools,
// HUD overlays and management panels.
import { useEffect, useRef, useState, useCallback } from 'react';
import type { GameMessage, GameState, Settings, ZoneType } from '../sim/types';
import { Sim } from '../sim/sim';
import { GameView, type Selection } from '../game/view';
import { OBJ_BY_ID } from '../content/objects';
import { WALL_BY_ID } from '../content/walls';
import { canPlaceObject, canPlaceWall, objWorldRect, wallWorldRect, isOwned, plotsW } from '../sim/layout';
import { wallFootprint } from '../climbing/wallFrame';
import * as A from '../sim/actions';
import { saveGame, recordScenarioStars } from '../sim/save';
import { audio } from '../audio/audio';
import { V3 } from '../util/math';
import { TopBar, CashBar, Objectives, RadialMenu, MenuBar, Toasts, DilemmaModal, ToolHint, CameraPad, type PanelId } from './hud';
import { BuildDrawer } from './BuildDrawer';
import { Inspector } from './Inspector';
import { Panel } from './panels/Panel';
import { money } from './common';

export type Tool =
  | { kind: 'select' }
  | { kind: 'object'; type: string; rot: number }
  | { kind: 'wall'; type: string; rot: number; width: number; color: string }
  | { kind: 'zone'; zone: ZoneType }
  | { kind: 'partition'; mode: 'wall' | 'door' | 'window' | 'remove' }
  | { kind: 'expand' }
  | { kind: 'remove' }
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
  settings: Settings;
  setSettings: (s: Settings) => void;
  exit: () => void;
  load: (st: GameState) => void;
  tick: number;
}

const BUBBLES: Record<string, string> = { happy: '😊', angry: '😠', disgust: '🤢', hurt: '🤕', sad: '😞', thirsty: '💧', wait: '⏳' };

export function GameScreen({ initial, settings, setSettings, onExit, onLoad }: { initial: GameState; settings: Settings; setSettings: (s: Settings) => void; onExit: () => void; onLoad: (st: GameState) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const simRef = useRef<Sim | null>(null);
  const viewRef = useRef<GameView | null>(null);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [tool, setToolS] = useState<Tool>({ kind: 'select' });
  const toolRef = useRef(tool); toolRef.current = tool;
  const [selection, setSelection] = useState<Selection>(null);
  const [panel, setPanel] = useState<{ id: PanelId; tab?: string } | null>(null);
  const [drawer, setDrawer] = useState<'build' | 'walls' | 'zones' | null>(null);
  const [drawerCat, setDrawerCat] = useState<string | undefined>(undefined);
  const [toasts, setToasts] = useState<(GameMessage & { t: number })[]>([]);
  const [banner, setBanner] = useState<string | null>(null);
  const dragRef = useRef<{ x: number; z: number } | null>(null);
  const settingsRef = useRef(settings); settingsRef.current = settings;

  const toast = useCallback((kind: GameMessage['kind'], title: string, body = '') => {
    setToasts((t) => [...t.slice(-4), { id: Math.random(), day: 0, minute: 0, kind, title, body, t: performance.now() }]);
  }, []);

  // ------------------------------------------------------------ boot
  useEffect(() => {
    let disposed = false;
    const sim = new Sim(initial);
    simRef.current = sim;
    const view = new GameView();
    viewRef.current = view;
    (window as any).__sim = sim; (window as any).__view = view;
    sim.listeners.push({
      message: (m) => {
        if (m.kind === 'info' && /offer/i.test(m.title)) { /* quieter */ }
        setToasts((t) => [...t.slice(-4), { ...m, t: performance.now() }]);
        audio.play(m.kind === 'milestone' ? 'milestone' : m.kind === 'good' ? 'good' : m.kind === 'bad' ? 'bad' : m.kind === 'warn' ? 'warn' : 'click');
      },
      sound: (k, x, z) => {
        const v = viewRef.current; if (!v?.cam || sim.speed > 8) return;
        const d = Math.hypot(v.cam.target.x - x, v.cam.target.z - z);
        if (k === 'build' || d < v.cam.radius * 0.8) audio.play(k);
      },
      dayEnd: (day) => {
        setBanner(`Day ${day + 1} complete`);
        setTimeout(() => setBanner(null), 3500);
        const s = sim.st;
        const stars = s.objectives.filter((o) => o.done).reduce((m, o) => Math.max(m, o.star), 0);
        if (stars && !s.cheated && !s.sandbox) recordScenarioStars(s.scenarioId, stars);
        if (settingsRef.current.autosave) saveGame(s, 'auto');
      },
    });
    view.init(canvasRef.current!, sim, settings.renderer, settings.quality).then(() => {
      if (disposed) { view.dispose(); return; }
      view.cam.edgeScroll = settings.edgeScroll;
      view.cam.leftDragPans = () => toolRef.current.kind === 'select';
      view.cam.blockInput = () => document.activeElement instanceof HTMLInputElement;
      let last = performance.now();
      let audioT = 0;
      view.onFrame = () => updateLabels(view, sim);
      view.engine.runRenderLoop(() => {
        const now = performance.now();
        const dt = Math.min(0.1, (now - last) / 1000); last = now;
        try { sim.update(dt); } catch (e) { console.error(e); }
        view.frame(dt);
        audioT += dt;
        if (audioT > 0.5) { audioT = 0; audio.paused = sim.paused; audio.setOccupancy(sim.occupancyNow); }
      });
      setReady(true);
    }).catch((e) => { console.error(e); setErr(String(e?.message ?? e)); });
    const iv = setInterval(() => setTick((t) => t + 1), 250);
    return () => { disposed = true; clearInterval(iv); try { view.dispose(); } catch { /* not initialised */ } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (viewRef.current?.cam) viewRef.current.cam.edgeScroll = settings.edgeScroll; if (viewRef.current?.rig) viewRef.current.setQuality(settings.quality); }, [settings.edgeScroll, settings.quality]);

  // ------------------------------------------------------------ 3D labels
  const labelPool = useRef<HTMLDivElement[]>([]);
  function updateLabels(view: GameView, sim: Sim) {
    const root = labelsRef.current; if (!root) return;
    let n = 0;
    const get = () => {
      let el = labelPool.current[n];
      if (!el) { el = document.createElement('div'); root.appendChild(el); labelPool.current.push(el); }
      n++; el.style.display = ''; return el;
    };
    const close = view.cam.radius < 45;
    const sel = view.selection;
    const p = new V3();
    for (const [id, v] of view.views) {
      const a = sim.byId.get(id);
      if (!a || !v.root.isEnabled()) continue;
      const isSel = sel?.kind === 'agent' && sel.id === id;
      if (!isSel && !(a.bubble && close)) continue;
      v.pelvisWorld(p);
      const sp = view.screenPos(p.x, p.y + 1.05, p.z);
      if (!sp.visible) continue;
      const el = get();
      if (isSel) {
        const name = a.kind === 'staff' ? sim.st.staff.find((s) => s.id === a.staffId)?.name : sim.persons.get(a.personId)?.name;
        el.className = 'label3d';
        el.textContent = `${a.bubble ? BUBBLES[a.bubble] + ' ' : ''}${name ?? ''}`;
      } else { el.className = 'bubble3d'; el.textContent = BUBBLES[a.bubble!] ?? '💭'; }
      el.style.left = `${sp.x}px`; el.style.top = `${sp.y}px`;
      if (n > 40) break;
    }
    for (let i = n; i < labelPool.current.length; i++) labelPool.current[i].style.display = 'none';
  }

  // ------------------------------------------------------------ tools
  const setTool = useCallback((t: Tool) => {
    setToolS(t);
    const view = viewRef.current; if (!view) return;
    view.ghost = null; view.rectPreview = null;
    view.overlayMode = t.kind === 'zone' ? 'zones' : t.kind === 'expand' ? 'plots' : 'none';
    if (tipRef.current) tipRef.current.style.display = 'none';
  }, []);

  const select = useCallback((s: Selection) => {
    setSelection(s);
    if (viewRef.current) { viewRef.current.selection = s; if (!s) viewRef.current.cam.follow = null; }
  }, []);

  const showTip = (sx: number, sy: number, text: string | null, bad = false) => {
    const el = tipRef.current; if (!el) return;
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
    const view = viewRef.current, sim = simRef.current; if (!view || !sim || !ready) return;
    const rect = canvasRef.current!.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    const g = view.groundAt(sx, sy);
    const t = toolRef.current;
    if (!g) return;
    const st = sim.st;
    if (t.kind === 'object') {
      const def = OBJ_BY_ID[t.type];
      const o = originFor(g.x, g.z, def.w, def.d, t.rot);
      view.ghost = { kind: 'object', type: t.type, x: o.x, z: o.z, rot: t.rot };
      const c = canPlaceObject(st, t.type, o.x, o.z, t.rot);
      showTip(sx, sy, c.ok ? `${def.name} · ${money(def.cost)}` : c.reason ?? 'Blocked', !c.ok || !sim.canAfford(def.cost));
    } else if (t.kind === 'wall') {
      const fp = wallFootprint(t.type, t.width);
      const o = originFor(g.x, g.z, t.width, fp.d, t.rot);
      view.ghost = { kind: 'wall', type: t.type, x: o.x, z: o.z, rot: t.rot, width: t.width };
      const c = canPlaceWall(st, t.type, o.x, o.z, t.rot, t.width);
      const cost = A.wallCost(t.type, t.width);
      showTip(sx, sy, c.ok ? `${WALL_BY_ID[t.type].name} · ${t.width} m · ${money(cost)}` : c.reason ?? 'Blocked', !c.ok || !sim.canAfford(cost));
    } else if (t.kind === 'move') {
      let w: number, d: number;
      if (t.isWall) { w = t.width!; d = wallFootprint(t.type, t.width!).d; } else { w = OBJ_BY_ID[t.type].w; d = OBJ_BY_ID[t.type].d; }
      const o = originFor(g.x, g.z, w, d, t.rot);
      view.ghost = { kind: t.isWall ? 'wall' : 'object', type: t.type, x: o.x, z: o.z, rot: t.rot, width: t.width, moveId: t.id };
      const c = t.isWall ? canPlaceWall(st, t.type, o.x, o.z, t.rot, t.width!, t.id) : canPlaceObject(st, t.type, o.x, o.z, t.rot, t.id);
      showTip(sx, sy, c.ok ? (t.isWall ? `Move wall · ${money(Math.round(A.wallCost(t.type, t.width!) * 0.25))}` : 'Move (free)') : c.reason ?? 'Blocked', !c.ok);
    } else if (t.kind === 'zone') {
      const cx = Math.floor(g.x), cz = Math.floor(g.z);
      const s = dragRef.current ?? { x: cx, z: cz };
      const x0 = Math.min(s.x, cx), x1 = Math.max(s.x, cx) + 1, z0 = Math.min(s.z, cz), z1 = Math.max(s.z, cz) + 1;
      view.rectPreview = { x0, z0, x1, z1, ok: isOwned(st, cx, cz) };
      const n = (x1 - x0) * (z1 - z0);
      showTip(sx, sy, dragRef.current ? `${n} m² · ${money(t.zone === 'none' ? 0 : n * 12)}` : 'Drag to paint', false);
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
    } else if (t.kind === 'remove') {
      const p = view.pick(sx, sy);
      if (p && p.kind !== 'agent') {
        view.selection = p;
        const o = p.kind === 'object' ? st.objects.find((x) => x.id === p.id) : null;
        const w = p.kind === 'wall' ? sim.wall(p.id) : null;
        const refund = o ? OBJ_BY_ID[o.type].cost * 0.4 : w ? A.wallCost(w.type, w.width) * 0.4 : 0;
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
    const rect = canvasRef.current!.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    const t = toolRef.current;
    const g = view.groundAt(sx, sy);
    if (t.kind === 'select') return; // selection happens on pointer-up, so left-drag can pan
    if (!g) return;
    if (t.kind === 'object' && view.ghost) {
      const gh = view.ghost;
      if (fail(A.buildObject(sim, t.type, gh.x, gh.z, t.rot)) && !e.shiftKey) { /* keep tool for repeated placement */ }
    } else if (t.kind === 'wall' && view.ghost) {
      const gh = view.ghost;
      if (fail(A.buildWall(sim, t.type, gh.x, gh.z, t.rot, t.width, t.color))) { setTool({ kind: 'select' }); select(null); }
    } else if (t.kind === 'move' && view.ghost) {
      const gh = view.ghost;
      if (fail(A.moveThing(sim, t.id, gh.x, gh.z, t.rot))) { audio.play('build'); setTool({ kind: 'select' }); select({ kind: t.isWall ? 'wall' : 'object', id: t.id }); }
    } else if (t.kind === 'zone') {
      dragRef.current = { x: Math.floor(g.x), z: Math.floor(g.z) };
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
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

  const onUp = (e: React.PointerEvent) => {
    const view = viewRef.current, sim = simRef.current; if (!view || !sim) return;
    const t = toolRef.current;
    if (t.kind === 'select' && e.button === 0 && view.cam.lastDragDist < 6) {
      const rect = canvasRef.current!.getBoundingClientRect();
      const p = view.pick(e.clientX - rect.left, e.clientY - rect.top);
      select(p);
      if (p) audio.play('click');
      return;
    }
    if (t.kind === 'zone' && dragRef.current && e.button === 0) {
      const rect = canvasRef.current!.getBoundingClientRect();
      const g = view.groundAt(e.clientX - rect.left, e.clientY - rect.top);
      const s = dragRef.current; dragRef.current = null;
      if (g && fail(A.paintZone(sim, t.zone, s.x, s.z, Math.floor(g.x), Math.floor(g.z)))) audio.play('build');
    }
  };

  // ------------------------------------------------------------ keyboard
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const sim = simRef.current; if (!sim) return;
      const t = toolRef.current;
      if (e.key === ' ') { e.preventDefault(); sim.paused = !sim.paused; setTick((x) => x + 1); }
      else if (['1', '2', '3', '4'].includes(e.key)) { sim.paused = false; sim.speed = [1, 3, 8, 20][+e.key - 1]; setTick((x) => x + 1); }
      else if (e.key === 'Escape') { if (t.kind !== 'select') setTool({ kind: 'select' }); else if (panel) setPanel(null); else select(null); }
      else if (e.key.toLowerCase() === 'r' && (t.kind === 'object' || t.kind === 'wall' || t.kind === 'move')) { setTool({ ...t, rot: (t.rot + (e.shiftKey ? 3 : 1)) % 4 } as Tool); }
      else if (t.kind === 'wall' && (e.key === '[' || e.key === ']')) {
        const def = WALL_BY_ID[t.type];
        setTool({ ...t, width: Math.max(def.minW, Math.min(def.maxW, t.width + (e.key === ']' ? 1 : -1))) });
      } else if (e.key === 'Delete' && selection && selection.kind !== 'agent') { if (fail(A.removeThing(sim, selection.id))) select(null); }
    };
    window.addEventListener('keydown', kd);
    return () => window.removeEventListener('keydown', kd);
  });

  // retire old toasts
  useEffect(() => { const now = performance.now(); if (toasts.some((t) => now - t.t > 7000)) setToasts((ts) => ts.filter((t) => now - t.t <= 7000)); }, [tick, toasts]);

  const sim = simRef.current, view = viewRef.current;
  const ctx: Ctx | null = sim && view && ready ? {
    sim, view, tool, setTool, select, selection, tick, settings, setSettings, toast,
    openPanel: (p, tab) => setPanel(p ? { id: p, tab } : null),
    exit: () => { if (settings.autosave) saveGame(sim.st, 'auto'); onExit(); },
    load: onLoad,
  } : null;

  return (
    <div className="game">
      <canvas ref={canvasRef} className="main" onPointerMove={onMove} onPointerDown={onDown} onPointerUp={onUp} onPointerLeave={() => showTip(0, 0, null)} />
      <div className="hud" style={{ pointerEvents: 'none' }}>
        <div ref={labelsRef} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} />
        <div ref={tipRef} className="cursor-tip" style={{ display: 'none' }} />
        {ctx && <>
          <TopBar ctx={ctx} />
          <CashBar ctx={ctx} />
          {!panel && <Objectives ctx={ctx} />}
          <RadialMenu ctx={ctx} drawer={drawer === 'walls' ? 'walls:' + (drawerCat ?? 'Bouldering') : drawer} panel={panel?.id ?? null}
            setDrawer={(d, cat) => { setDrawer(d); setDrawerCat(cat); if (d) setPanel(null); }}
            setPanel={(p) => { setPanel(p ? { id: p } : null); if (p) setDrawer(null); }} />
          <MenuBar ctx={ctx} panel={panel?.id ?? null} setPanel={(p) => { setPanel(p ? { id: p } : null); if (p) setDrawer(null); }} />
          {drawer && <BuildDrawer key={drawer + (drawerCat ?? '')} ctx={ctx} mode={drawer} initialCat={drawerCat} close={() => { setDrawer(null); setTool({ kind: 'select' }); }} />}
          {!drawer && selection && <Inspector ctx={ctx} />}
          {panel && <Panel ctx={ctx} id={panel.id} tab={panel.tab} close={() => setPanel(null)} />}
          <ToolHint ctx={ctx} />
          <CameraPad ctx={ctx} />
          <Toasts toasts={toasts} dismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))} ctx={ctx} />
          <DilemmaModal ctx={ctx} />
          {banner && <div className="daybanner">{banner}</div>}
        </>}
      </div>
      {!ready && <div className="loading">{err ? <><b>Could not start the 3D renderer</b><span className="muted">{err}</span><button className="btn" onClick={onExit}>Back to menu</button></> : <><div className="spinner" /><span className="muted">Building your gym…</span></>}</div>}
    </div>
  );
}
