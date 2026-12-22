// The scrapbook: small photographs of good moments, kept in the browser between games.
export interface Photo { id: string; src: string; title: string; gym: string; day: number }
const KEY = 'crux.album', MAX = 18;
let list: Photo[] | null = null;
export function album(): Photo[] { if (!list) { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); list = Array.isArray(v) ? v.filter((p) => typeof p?.src === 'string' && p.src.startsWith('data:image/')) : []; } catch { list = []; } } return list!; }
function keep(l: Photo[]) {
  list = l;
  // if the browser is short of room, let the oldest go until it fits
  for (let k = l.length; k > 0; k--) { try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, k))); return; } catch { /* full or unavailable */ } }
  if (!l.length) try { localStorage.removeItem(KEY); } catch { /* unavailable */ }
}
export function addPhoto(p: Omit<Photo, 'id'>) { keep([{ ...p, id: `${Date.now()}${Math.floor(Math.random() * 1000)}` }, ...album()].slice(0, MAX)); }
export const removePhoto = (id: string) => keep(album().filter((p) => p.id !== id));
