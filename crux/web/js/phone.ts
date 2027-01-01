// Phones and tablets get their own smaller models and pictures (small.mjs, small.py) and a lighter way of drawing (gpu.ts). Safari stops a page that asks for more than it can spare.
const q = new URLSearchParams(location.search);
/** Add ?phone or ?full to the address to try either one anywhere. */
export const small = q.has('phone') || !q.has('full') && matchMedia('(pointer: coarse)').matches;
/** Whether the last visit was cut short. A page that's stopped never gets to say goodbye, so this starts the next one in a lighter way. */
const key = 'gym-open', get = () => { try { return JSON.parse(localStorage.getItem(key) ?? 'null') as { open: boolean; falls: number } | null; } catch { return null; } }, set = (open: boolean, falls: number) => { try { localStorage.setItem(key, JSON.stringify({ open, falls })); } catch { /* nowhere to write it down */ } };
const was = get(); export let falls = was ? Math.min(3, was.falls + (was.open ? 1 : 0)) : 0;
set(!document.hidden, falls); document.addEventListener('visibilitychange', () => set(!document.hidden, falls)); let leaving = false; addEventListener('pagehide', () => { leaving = true; set(false, falls); }); addEventListener('pageshow', () => { leaving = false; set(true, falls); });
/** Something gave way while it was running. True if it's worth opening the page again in a lighter way. */
export const fell = () => { if (leaving) return true; const again = falls < 3; falls = Math.min(3, falls + 1); set(false, falls); return again; };
/** It has been running happily for a good while. */
export const well = () => { if (falls) { falls--; set(!document.hidden, falls); } };
