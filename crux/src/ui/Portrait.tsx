// Somebody's photo: their own 3D model, sat in the studio (game/studio.ts), on a backdrop in their team's colour.
import { Svg } from './look';
import { useEffect, useMemo, useState } from 'react';
import type { Appearance } from '../character/appearance';
import type { GameView } from '../game/view';
import { moodBand } from '../game/studio';

export function Portrait({ view, looks, mood = 0.8, size = 60, color, tag }: { view: GameView; looks: Appearance | (() => Appearance); mood?: number; size?: number; color: string; /** who it is, when the looks have to be worked out */ tag?: string }) {
  const id = useMemo(() => tag ?? JSON.stringify(looks), [tag ?? looks]), key = `${id}|${moodBand(mood)}`, studio = view.studio;
  const [pic, setPic] = useState<string | undefined>(() => studio.have(key));
  // the last photo stays up while a new one is taken, so a change of mood never blinks
  useEffect(() => studio.ask(key, typeof looks === 'function' ? looks : () => looks, mood, setPic), [key]);
  return <span className={`portrait ${pic ? 'in' : ''}`} style={{ width: size, height: size, ['--who' as string]: color }} aria-hidden="true">
    {pic ? <img src={pic} alt="" draggable={false} /> : <Svg viewBox="0 0 48 48"><circle cx="24" cy="19" r="9" /><path d="M6 50c0-11 8-17 18-17s18 6 18 17z" /></Svg>}
  </span>;
}
