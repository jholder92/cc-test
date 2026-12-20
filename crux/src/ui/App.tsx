import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import type { GameState, Settings } from '../sim/types';
import { Menu } from './Menu';
import { GameScreen } from './GameScreen';
import { loadSettings, saveSettings } from './common';
import { audio } from '../audio/audio';

function App() {
  const [st, setSt] = useState<GameState | null>(null);
  const [settings, setSettingsS] = useState<Settings>(loadSettings);
  const [gameKey, setGameKey] = useState(0);
  const setSettings = (s: Settings) => { setSettingsS(s); saveSettings(s); audio.setVolumes({ music: s.music, sfx: s.sfx, ambience: s.ambience }); };
  const start = (g: GameState) => { audio.start(); audio.setVolumes({ music: settings.music, sfx: settings.sfx, ambience: settings.ambience }); setSt(g); setGameKey((k) => k + 1); };
  if (!st) return <Menu onStart={start} settings={settings} setSettings={setSettings} />;
  return <GameScreen key={gameKey} initial={st} settings={settings} setSettings={setSettings} onExit={() => setSt(null)} onLoad={start} />;
}

export function mount(el: HTMLElement) {
  createRoot(el).render(<App />);
}
