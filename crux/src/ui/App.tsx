import { createRoot } from 'react-dom/client';
import { useRef, useState } from 'react';
import type { GameState, Settings } from '../sim/types';
import { Menu } from './Menu';
import { GameScreen } from './GameScreen';
import { loadSettings, saveSettings } from './common';
import { setLook } from './look';
import { audio } from '../audio/audio';
import { copyGame } from '../sim/save';
import { lower, vanished } from '../engine/device';

const eased = (from: string, to: string) => `${from[0].toUpperCase() + from.slice(1)} graphics needed more memory than this device could spare, so the game is on ${to[0].toUpperCase() + to.slice(1)} now. You can change it in Settings.`;
/** Settings to open with: a step lighter if the game was too much for this phone last time. */
const opened = (() => {
  const s = loadSettings(); if (!vanished || s.quality !== vanished) return { s, note: '' };
  const next = { ...s, quality: lower(vanished), picked: true }; saveSettings(next); return { s: next, note: eased(vanished, next.quality) };
})();

function App() {
  const [st, setSt] = useState<GameState | null>(null);
  const [settings, setSettingsS] = useState<Settings>(opened.s);
  const live = useRef(settings); live.current = settings; // the game screen holds on to the handlers it started with
  setLook(settings.look === 'pixel');
  const [note, setNote] = useState(opened.note);
  const [gameKey, setGameKey] = useState(0);
  const setSettings = (s: Settings) => { setSettingsS(s); saveSettings(s); audio.setVolumes({ music: s.music, sfx: s.sfx, ambience: s.ambience }); };
  const start = (g: GameState) => { audio.start(); audio.setVolumes({ music: settings.music, sfx: settings.sfx, ambience: settings.ambience }); setSt(g); setGameKey((k) => k + 1); };
  if (!st) return <Menu onStart={start} settings={settings} setSettings={setSettings} />;
  /** The graphics card gave up. Start the picture again from where the game was, lighter if that was the trouble. */
  const recover = (g: GameState, ease: boolean, same = false) => {
    const q = live.current.quality, to = ease ? lower(q) : q;
    if (to !== q) { setSettings({ ...live.current, quality: to, picked: true }); setNote(eased(q, to)); }
    setSt(same ? g : copyGame(g)); setGameKey((k) => k + 1);
  };
  return <GameScreen key={gameKey} initial={st} settings={settings} setSettings={setSettings} onExit={() => setSt(null)} onLoad={start} onLost={recover} note={note} onNoted={() => setNote('')} />;
}

export function mount(el: HTMLElement) {
  createRoot(el).render(<App />);
}
