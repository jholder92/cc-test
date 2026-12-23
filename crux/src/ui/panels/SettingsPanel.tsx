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
