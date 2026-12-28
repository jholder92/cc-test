import { art, look } from './look';
import { useState } from 'react';
import type { GameState, Settings } from '../sim/types';
import { SCENARIOS, type ScenarioDef } from '../content/progression';
import { newGame } from '../sim/create';
import { listSaves, loadGame, deleteSave, isAuto, scenarioProgress } from '../sim/save';
import { BringIn, CodeBox, SendSave } from './SaveCodes';
import { DeleteSave, Stars, money, Slider } from './common';
import { SettingsBody } from './panels/SettingsPanel';

export function Menu({ onStart, settings, setSettings }: { onStart: (st: GameState) => void; settings: Settings; setSettings: (s: Settings) => void }) {
  const [saves, setSaves] = useState(listSaves);
  const prog = scenarioProgress();
  const [pick, setPick] = useState<ScenarioDef | null>(null);
  const [name, setName] = useState('');
  const [sb, setSb] = useState({ infiniteMoney: false, allUnlocked: true, difficulty: 1 });
  const [showSettings, setShowSettings] = useState(false);
  // anything you've already played stays open, even if the path to it has changed since
  const unlocked = (s: ScenarioDef) => !s.unlockAfter || (prog[s.unlockAfter] ?? 0) >= 1 || (prog[s.id] ?? 0) >= 1 || saves.some((v) => v.scenarioId === s.id) || (window as any).__unlockAll || new URLSearchParams(location.search).has('unlock');
  const auto = saves.find((s) => isAuto(s.slot)); // the newest one
  const begin = () => {
    if (!pick) return;
    const { st } = newGame(pick.id, { seed: (Math.random() * 1e9) | 0, gymName: name.trim() || undefined, sandbox: pick.sandbox ? sb : undefined });
    onStart(st);
  };
  const load = (slot: string) => { const st = loadGame(slot); if (st) onStart(st); };
  const [code, setCode] = useState(''), [added, setAdded] = useState('');
  const arrived = (slot: string) => { setSaves(listSaves()); setAdded(slot); };

  return (
    <div className={`menu ${look.pixel ? 'pixel' : ''}`}>
      <div className="backdrop" style={{ backgroundImage: `url(${art('menu', 'hero')})` }} />
      <div className="wrap">
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <div>
            <div className="logo">Climbing Gym <span>Tycoon</span></div>
            <div className="muted" style={{ fontSize: 15, marginTop: 6 }}>Design, set, run and grow the gym everyone wants to climb at.</div>
          </div>
          <span className="spacer" />
          {auto && <button className="btn primary" style={{ padding: '10px 18px', fontSize: 14 }} onClick={() => load(auto.slot)}>Continue · {auto.gymName}, day {auto.day + 1}</button>}
          <button className="btn" style={{ padding: '10px 14px' }} onClick={() => setShowSettings(true)}>Settings</button>
        </div>

        <div className="col" style={{ gap: 10 }}>
          <h4>Your gyms</h4>
          <div className="scen">
            {SCENARIOS.map((s) => {
              const ok = unlocked(s);
              return (
                <button key={s.id} className={`scard ${ok ? '' : 'locked'}`} onClick={() => ok && (setPick(s), setName(''))}>
                  <div className="pic"><img src={art('menu', s.id)} alt="" loading="lazy" draggable={false} />{!s.sandbox && (prog[s.id] ?? 0) > 0 && <span className="won"><Stars v={prog[s.id] ?? 0} /></span>}</div>
                  <span className="sub">{s.subtitle}</span>
                  <h3>{s.name}</h3>
                  <p>{s.desc}</p>
                  <div className="meta">
                    {s.sandbox ? <><span className="tag accent">Free build</span><span className="tag">{s.members ? 'Ready to go' : 'Nothing built'}</span></> : <>
                      <span className="tag">{money(s.money)}</span>
                      <span className="tag">{s.lot.startPlots.length * s.lot.plot * s.lot.plot} m²</span>
                      <span className="tag">{s.height} m high</span>
                      <span className="tag">{s.members} members</span>
                      <span className={`tag ${s.difficulty > 1.15 ? 'bad' : s.difficulty < 1 ? 'good' : ''}`}>{s.difficulty > 1.15 ? 'Hard' : s.difficulty >= 1 ? 'Normal' : 'Easy'}</span>
                    </>}
                    {!ok && <span className="tag">🔒 Earn 1★ in {SCENARIOS.find((x) => x.id === s.unlockAfter)?.name}</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {saves.length > 0 && (
          <div className="col" style={{ gap: 10 }}>
            <h4>Saved games</h4>
            <div className="card" style={{ padding: 0 }}>
              <table>
                <thead><tr><th>Gym</th><th>Scenario</th><th>Day</th><th>Cash</th><th>Members</th><th>Rep</th><th>Saved</th><th /><th /></tr></thead>
                <tbody>
                  {saves.sort((a, b) => b.savedAt - a.savedAt).map((m) => (
                    <tr key={m.slot} className="clickable" onClick={() => load(m.slot)}>
                      <td><b>{m.gymName}</b> {isAuto(m.slot) && <span className="tag">auto</span>}</td>
                      <td className="muted">{SCENARIOS.find((s) => s.id === m.scenarioId)?.name}</td>
                      <td>{m.day + 1}</td><td>{money(m.money)}</td><td>{m.members}</td><td><Stars v={m.reputation} size={11} /></td>
                      <td className="muted">{new Date(m.savedAt).toLocaleString()}</td>
                      <td><SendSave slot={m.slot} onCode={setCode} /></td>
                      <td><DeleteSave onDelete={() => { deleteSave(m.slot); setSaves(listSaves()); }} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {code && <CodeBox code={code} onClose={() => setCode('')} />}
        {added && <div className="card" role="status">{`“${added}” has been added to your saved games.`}</div>}
        <BringIn onSaved={arrived} />
        <div className="dim desktop-only" style={{ fontSize: 12 }}>Drag to move · right-drag to turn · pinch or wheel to zoom · Q/E turn · Space pause · 1–4 speed · R rotates what you're placing · Ctrl+Z undo</div>
        <div className="dim touch-only" style={{ fontSize: 12.5, lineHeight: 1.5 }}>One finger moves the view. Pinch to zoom, twist to turn, and slide two fingers up or down to tilt.</div>
      </div>

      {pick && (
        <div className="modal-bg" onClick={() => setPick(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <img className="modalpic" src={art('menu', pick.id)} alt="" draggable={false} />
            <div className="sub dim" style={{ textTransform: 'uppercase', fontSize: 11, letterSpacing: '.08em' }}>{pick.subtitle}</div>
            <h2>{pick.name}</h2>
            <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>{pick.desc}</p>
            {!pick.sandbox && <div className="col">
              <h4>Goals</h4>
              {pick.objectives.map((o, i) => <div key={i} className="row"><span className="stars">{'★'.repeat(o.star)}</span><span>{o.label}</span></div>)}
            </div>}
            <label className="col"><span className="muted">Gym name</span><input type="text" placeholder="Leave blank for a suggested name" value={name} onChange={(e) => setName(e.target.value)} /></label>
            {pick.sandbox && <div className="col">
              <label className="row"><input type="checkbox" checked={sb.infiniteMoney} onChange={(e) => setSb({ ...sb, infiniteMoney: e.target.checked })} /> Unlimited money</label>
              <label className="row"><input type="checkbox" checked={sb.allUnlocked} onChange={(e) => setSb({ ...sb, allUnlocked: e.target.checked })} /> Everything unlocked</label>
              <Slider label="Customer demand" value={sb.difficulty} min={0.6} max={1.5} step={0.05} onChange={(v) => setSb({ ...sb, difficulty: v })} fmt={(v) => (v < 0.9 ? 'Generous ' : v > 1.1 ? 'Tough ' : 'Normal ') + v.toFixed(2)} />
            </div>}
            <div className="row"><span className="spacer" /><button className="btn" onClick={() => setPick(null)}>Cancel</button><button className="btn primary" onClick={begin}>Open the doors</button></div>
          </div>
        </div>
      )}
      {showSettings && (
        <div className="modal-bg" onClick={() => setShowSettings(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Settings</h2>
            <SettingsBody settings={settings} setSettings={setSettings} />
            <div className="row"><span className="spacer" /><button className="btn primary" onClick={() => setShowSettings(false)}>Done</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
