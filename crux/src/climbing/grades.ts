// Difficulty model. Internally every route and climber uses a continuous
// difficulty number d in [0, 17] (≈ boulder V-scale + 1). Display formats
// differ by discipline: V-scale for bouldering, French sport grades for ropes.

export const MAX_GRADE = 17;
const V = ['VB', 'V0', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8', 'V9', 'V10', 'V11', 'V12', 'V13', 'V14', 'V15', 'V16'];
const FR = ['4', '4+', '5a', '5b', '5c', '6a', '6a+', '6b', '6b+', '6c', '6c+', '7a', '7a+', '7b', '7b+', '7c', '7c+', '8a', '8a+', '8b', '8b+', '8c', '8c+', '9a'];

export type Discipline = 'boulder' | 'toprope' | 'lead' | 'autobelay' | 'training' | 'kids';

export function gradeLabel(d: number, disc: Discipline): string {
  if (disc === 'boulder' || disc === 'training' || disc === 'kids') return V[Math.max(0, Math.min(V.length - 1, Math.round(d)))];
  return FR[Math.max(0, Math.min(FR.length - 1, Math.round(d * 1.4 + 0.6)))];
}

/** Ability band names used in analytics */
export const BANDS = [
  { id: 'beginner', name: 'Beginner', min: 0, max: 2.5 },
  { id: 'novice', name: 'Improver', min: 2.5, max: 5 },
  { id: 'intermediate', name: 'Intermediate', min: 5, max: 8 },
  { id: 'advanced', name: 'Advanced', min: 8, max: 11.5 },
  { id: 'elite', name: 'Elite', min: 11.5, max: 18 },
] as const;
export type BandId = (typeof BANDS)[number]['id'];
export function bandOf(d: number): BandId {
  for (const b of BANDS) if (d < b.max) return b.id;
  return 'elite';
}
export function bandName(id: BandId) { return BANDS.find((b) => b.id === id)!.name; }

/** Grade-tag colours shown in UI (independent of hold colour) */
export function gradeColor(d: number) {
  const stops = ['#62c370', '#4fb3d9', '#f2c94c', '#f2994a', '#eb5757', '#9b51e0', '#222'];
  return stops[Math.max(0, Math.min(stops.length - 1, Math.floor(d / 2.6)))];
}
