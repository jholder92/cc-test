import { useEffect, useRef } from 'react';
import type { GameState, Settings } from '../../sim/types';
import { Slider, pct } from '../common';
import { FriendsCard } from '../NameBox';

export function SettingsBody({ settings: s, setSettings, st }: { settings: Settings; setSettings: (s: Settings) => void; st?: GameState }) {
  const set = (p: Partial<Settings>) => setSettings({ ...s, ...p });
  return (
    <div className="col" style={{ gap: 12 }}>
      <FriendsCard st={st} />
      <div className="card col">
        <h4>Audio</h4>
        <Slider label="Music" value={s.music} min={0} max={1} step={0.05} onChange={(v) => set({ music: v })} fmt={pct} />
        <Slider label="Sound effects" value={s.sfx} min={0} max={1} step={0.05} onChange={(v) => set({ sfx: v })} fmt={pct} />
        <Slider label="Gym ambience" value={s.ambience} min={0} max={1} step={0.05} onChange={(v) => set({ ambience: v })} fmt={pct} />
      </div>
      <div className="card col">
        <h4>Graphics</h4>
        <div className="row"><span className="muted">Quality</span><span className="spacer" />
          <div className="tabs" style={{ width: 240 }}>{(['low', 'medium', 'high'] as const).map((q) => <button key={q} className={s.quality === q ? 'on' : ''} onClick={() => set({ quality: q, picked: true })}>{q[0].toUpperCase() + q.slice(1)}</button>)}</div>
        </div>
      </div>
      <div className="card col">
        <h4>Pixel art mode</h4>
        <div className="row"><span className="muted">How the gym is drawn</span><span className="spacer" />
          <div className="tabs" style={{ width: 200 }}>{([['3d', '3D'], ['pixel', 'Pixel art']] as const).map(([k, l]) => <button key={k} className={(s.look ?? '3d') === k ? 'on' : ''} onClick={() => set({ look: k })}>{l}</button>)}</div>
        </div>
        <span className="dim" style={{ fontSize: 11 }}>A little throwback to nineties management games. Everything you have built stays exactly as it is, and you can swap back whenever you like.</span>
      </div>
      <div className="card col">
        <h4>Gameplay</h4>
        <div className="row desktop-only"><span className="muted">Two-finger scroll or wheel</span><span className="spacer" />
          <div className="tabs" style={{ width: 240 }}>{([['auto', 'Automatic'], ['pan', 'Move'], ['zoom', 'Zoom']] as const).map(([k, l]) => <button key={k} className={(s.scroll ?? 'auto') === k ? 'on' : ''} onClick={() => set({ scroll: k })}>{l}</button>)}</div>
        </div>
        <span className="dim desktop-only" style={{ fontSize: 11 }}>Automatic moves the view on a trackpad and zooms on a mouse wheel. Pinch always zooms.</span>
        <label className="row desktop-only"><input type="checkbox" checked={s.edgeScroll} onChange={(e) => set({ edgeScroll: e.target.checked })} /> Scroll the camera at screen edges</label>
        <label className="row"><input type="checkbox" checked={s.autosave} onChange={(e) => set({ autosave: e.target.checked })} /> Autosave at the end of each day</label>
      </div>
    </div>
  );
}

/** Switch between the new menus and the ones the game started with. */
let swapped = false;
export function UiCard({ settings: s, setSettings }: { settings: Settings; setSettings: (s: Settings) => void }) {
  const old = s.ui === 'classic', at = useRef<HTMLDivElement>(null);
  // after a swap, land on the same switch in the other set of menus
  useEffect(() => { if (swapped) { swapped = false; at.current?.scrollIntoView({ block: 'center' }); } }, []);
  const go = (ui: 'new' | 'classic') => { if ((s.ui ?? 'new') === ui) return; swapped = true; setSettings({ ...s, ui }); };
  return <div className="card col" ref={at}>
    <h4>Menus</h4>
    <div className="row"><span className="muted">Which menus to use</span><span className="spacer" />
      <div className="tabs" style={{ width: 200 }}><button className={old ? '' : 'on'} onClick={() => go('new')}>New</button><button className={old ? 'on' : ''} onClick={() => go('classic')}>Classic</button></div></div>
    <span className="dim" style={{ fontSize: 11 }}>Your gym stays exactly as it is. You can swap back here whenever you like.</span>
  </div>;
}
