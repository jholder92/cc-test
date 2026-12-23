// What the pop acts play: one short song for every silly title. Each borrows the feel of a kind of
// record (how fast, what beat, which instruments) but every melody, riff and chord sequence here was
// written for this game. Nothing is transcribed from anybody's song.
//
// Notes are `degree.length`: a step of the scale (8 is the octave, 0 is just below the tonic, r is a
// rest) and how many sixteenths it lasts. Bars are divided by |.

export type Beat = 'four' | 'disco' | 'rock' | 'punk' | 'stomp' | 'motown' | 'shuffle' | 'half' | 'funk' | 'pop' | 'skank' | 'soft' | 'rnb' | 'march' | 'none';
export type Comp = 'chug' | 'jangle' | 'chop' | 'strum' | 'stab' | 'sparkle' | 'angular' | 'keys' | 'pad' | 'offbeat' | 'bubble' | 'ring';
export type Voice = 'glock' | 'marimba' | 'lead' | 'clean' | 'piano' | 'strings' | 'brass' | 'synth' | 'pluck' | 'flute' | 'organ' | 'twang' | 'fuzz';
export interface Song {
  bpm: number; /** midi note of the tonic */ key: number; scale: 'maj' | 'min' | 'mix' | 'dor'; swing?: number;
  /** chords for the verse and chorus, one a bar, as steps of the scale */ a: string; b: string;
  beat: [Beat, Beat]; bass: [string, string]; comp: [Comp[], Comp[]]; dirt?: number;
  /** the tune the band plays round the singing, and what plays it */ riff: string; on: Voice; /** where the riff comes back */ under?: 'verse' | 'chorus' | 'both';
  verse: string; chorus: string; /** singer's octave, up or down */ sing?: number;
}
const PUMP = 'x.x.x.x.x.x.x.x.', OCT = 'x.X.x.X.x.X.x.X.', LONG = 'x...............', TWO = 'x.......x.......', WALK = 'x..x..x.x..x..x.', FUNK = 'x..x.X..x.x..X.x', SYNC = 'x..x..x...x.x...', PUSH = 'x.....x.x.....x.', FOUR = 'x...x...x...x...';

export const SONGS: Record<string, Song[]> = {
  // bright, breathy pop with a wink
  woodworker: [
    { bpm: 104, key: 60, scale: 'maj', a: '1 6 2 5', b: '4 5 3 6', beat: ['four', 'disco'], bass: [SYNC, OCT], comp: [['chop'], ['chop', 'sparkle']], riff: '8.3 r.1 5.2 6.2 r.2 8.2 r.4 | 9.3 r.1 8.2 6.2 5.6 r.2', on: 'pluck', under: 'chorus',
      verse: 'r.2 3.2 5.2 3.2 5.2 6.2 5.4 | 3.2 1.2 3.2 1.2 -1.8 | r.2 4.2 4.2 6.2 4.4 2.4 | r.2 2.2 2.2 4.2 5.4 2.4', chorus: '8.2 6.6 r.2 4.2 6.2 8.2 | 9.2 7.6 r.2 5.2 7.2 9.2 | 10.2 9.2 7.4 5.2 7.2 r.4 | 8.4 6.2 5.2 6.8' },
    { bpm: 92, key: 62, scale: 'maj', swing: 0.3, a: '1 3 4 1', b: '6 4 1 5', beat: ['none', 'soft'], bass: [TWO, PUSH], comp: [['pad'], ['pad', 'sparkle']], riff: '5.6 3.2 1.8 | 2.4 3.4 5.8', on: 'twang', under: 'verse',
      verse: '3.4 5.6 3.2 1.4 | r.4 2.2 3.2 5.4 3.4 | 4.4 6.6 4.2 1.4 | r.4 1.2 2.2 3.8', chorus: '8.6 7.2 6.8 | 6.6 5.2 4.8 | 5.4 3.4 5.4 8.4 | 7.4 5.2 6.2 5.8' },
    { bpm: 122, key: 65, scale: 'maj', a: '4 1 5 6', b: '2 4 1 5', beat: ['disco', 'disco'], bass: [OCT, OCT], comp: [['chop', 'pad'], ['chop', 'sparkle']], riff: '5.2 r.2 8.2 5.2 r.2 6.2 8.2 r.2 | 9.4 8.2 5.2 6.4 r.4', on: 'strings', under: 'both',
      verse: '1.2 1.2 4.4 r.2 4.2 6.4 | 5.2 3.2 1.4 r.8 | 2.2 2.2 5.4 r.2 5.2 7.4 | 6.2 5.2 3.4 r.8', chorus: '9.8 8.2 6.6 | 8.8 6.2 4.6 | 5.2 8.2 r.2 8.2 7.2 8.2 5.4 | 7.6 5.2 7.4 9.4' },
    { bpm: 96, key: 58, scale: 'maj', swing: 0.34, a: '4 3 2 1', b: '2 3 4 5', beat: ['rnb', 'rnb'], bass: [PUSH, SYNC], comp: [['sparkle', 'pad'], ['keys', 'sparkle']], riff: '12.1 10.1 8.1 6.1 r.4 5.4 r.4 | 11.1 9.1 7.1 5.1 r.4 3.4 r.4', on: 'glock', under: 'both',
      verse: 'r.4 6.2 8.2 6.4 4.4 | r.4 5.2 7.2 5.4 3.4 | r.4 4.2 6.2 4.4 2.4 | 3.4 1.2 2.2 3.8', chorus: '6.2 8.2 9.4 r.2 8.2 6.4 | 7.2 9.2 10.4 r.2 9.2 7.4 | 8.2 10.2 11.4 10.2 8.2 6.4 | 9.4 7.4 5.8' },
  ],
  // fast, loud and very cheerful about it
  wontiams: [
    { bpm: 136, key: 65, scale: 'maj', a: '1 6 4 1', b: '4 5 1 6', dirt: 0.8, beat: ['pop', 'rock'], bass: [PUMP, PUMP], comp: [['chug'], ['ring', 'chug']], riff: '10.2 12.2 r.2 10.2 8.2 r.2 9.2 r.2 | 10.2 8.2 r.2 5.2 6.4 r.4', on: 'glock', under: 'both',
      verse: 'r.4 3.2 3.2 5.2 3.2 1.4 | r.4 1.2 3.2 5.2 6.2 3.4 | r.4 4.2 4.2 6.2 4.2 1.4 | 3.2 2.2 1.4 r.8', chorus: '8.4 6.2 8.4 r.2 8.2 6.2 | 9.4 7.2 9.4 r.6 | 10.4 8.2 5.4 r.2 5.2 8.2 | 10.4 9.2 8.10' },
    { bpm: 172, key: 57, scale: 'min', a: '1 1 6 7', b: '6 3 7 4', dirt: 1, beat: ['punk', 'punk'], bass: [PUMP, PUMP], comp: [['chug'], ['ring', 'chug']], riff: '1.2 1.2 5.2 1.2 1.2 4.2 1.2 3.2 | 1.2 1.2 7.2 1.2 6.4 5.4', on: 'fuzz', under: 'verse',
      verse: '5.2 5.2 5.2 3.2 5.4 r.4 | 5.2 5.2 5.2 8.2 5.4 r.4 | 6.2 6.2 6.2 5.2 3.4 r.4 | 7.4 5.4 4.8', chorus: '8.6 10.6 8.4 | 10.6 9.2 7.8 | 9.6 11.6 9.4 | 8.4 6.4 8.8' },
    { bpm: 104, key: 60, scale: 'mix', swing: 0.14, a: '1 1 4 1', b: '1 7 4 1', dirt: 0.3, beat: ['funk', 'four'], bass: [FUNK, FUNK], comp: [['stab'], ['stab', 'keys']], riff: '5.2 8.2 r.2 7.2 5.2 r.2 4.2 5.2 | r.2 3.2 5.2 r.2 1.4 r.4', on: 'marimba', under: 'both',
      verse: 'r.2 5.2 5.2 5.2 7.2 5.4 r.2 | r.2 3.2 5.2 3.2 1.4 r.4 | r.2 6.2 6.2 6.2 8.2 6.4 r.2 | 5.2 3.2 1.4 r.8', chorus: '8.4 8.4 10.2 8.6 | 9.4 7.4 4.8 | 8.4 8.4 11.2 8.6 | 10.2 8.2 5.4 8.8' },
    { bpm: 120, key: 62, scale: 'dor', a: '1 4 1 4', b: '3 7 1 4', beat: ['disco', 'disco'], bass: [SYNC, OCT], comp: [['chop'], ['chop', 'keys']], riff: '8.2 r.1 5.2 r.1 8.2 10.2 r.2 9.2 8.2 | r.2 6.2 8.2 r.2 4.2 6.2 r.4', on: 'marimba', under: 'both',
      verse: '1.2 3.2 5.2 r.2 5.2 3.2 1.4 | 4.2 6.2 8.2 r.2 6.2 4.2 1.4 | 1.2 3.2 5.2 r.2 8.2 5.2 3.4 | 4.4 6.4 4.8', chorus: '10.4 r.2 10.2 9.2 7.2 5.4 | 9.4 r.2 9.2 7.2 4.2 2.4 | 8.4 r.2 8.2 10.2 8.2 5.4 | 6.4 8.4 6.8' },
  ],
  // mirror balls and very good bass lines
  nosea: [
    { bpm: 116, key: 57, scale: 'min', a: '6 7 1 5', b: '4 6 1 7', beat: ['soft', 'four'], bass: [TWO, SYNC], comp: [['pad'], ['chop', 'pad']], riff: '8.2 r.2 10.2 r.1 8.1 r.2 7.2 5.4 | 8.2 r.2 7.2 r.1 5.1 r.2 4.2 5.4', on: 'brass', under: 'chorus', sing: 0,
      verse: '3.2 3.2 3.2 1.2 3.4 r.4 | 4.2 4.2 4.2 2.2 4.4 r.4 | 5.2 5.2 5.2 3.2 5.4 r.4 | 7.4 5.4 2.8', chorus: '8.4 6.4 4.8 | 6.2 8.2 10.4 8.8 | 5.2 r.2 5.2 8.2 r.2 5.2 3.4 | 4.4 2.4 7.8' },
    { bpm: 118, key: 55, scale: 'dor', a: '1 1 4 1', b: '1 7 4 5', beat: ['four', 'disco'], bass: [FUNK, OCT], comp: [['bubble'], ['bubble', 'chop']], riff: '1.3 3.1 r.2 5.2 4.2 3.2 1.4 | 1.3 3.1 r.2 7.2 5.6 r.2', on: 'fuzz', under: 'both',
      verse: 'r.8 5.2 7.2 8.4 | r.4 7.2 5.2 3.8 | r.8 6.2 8.2 9.4 | r.4 8.2 7.2 5.8', chorus: '10.2 r.2 8.2 r.2 5.4 8.4 | 9.2 r.2 7.2 r.2 4.4 7.4 | 8.2 r.2 6.2 r.2 4.4 6.4 | 9.4 7.4 5.8' },
    { bpm: 124, key: 59, scale: 'min', a: '1 7 4 3', b: '6 4 1 7', beat: ['four', 'disco'], bass: [OCT, 'x.X.xxX.x.X.xXx.'], comp: [['chop'], ['chop', 'pad']], riff: '12.4 11.2 10.4 8.2 r.4 | 9.4 8.2 7.4 5.2 r.4', on: 'strings', under: 'chorus',
      verse: '1.2 1.2 r.2 3.2 1.2 r.2 5.4 | 2.2 2.2 r.2 4.2 2.2 r.2 7.4 | 4.2 4.2 r.2 6.2 4.2 r.2 8.4 | 5.4 3.4 r.8', chorus: '8.2 8.2 8.2 10.2 r.2 8.2 6.4 | 6.2 6.2 6.2 8.2 r.2 6.2 4.4 | 5.2 5.2 8.4 r.2 10.2 8.4 | 9.6 7.2 9.8' },
    { bpm: 103, key: 58, scale: 'min', a: '4 1 6 5', b: '1 3 4 7', beat: ['four', 'disco'], bass: [SYNC, OCT], comp: [['chop', 'keys'], ['chop', 'pad']], riff: '5.2 7.2 8.2 r.2 8.2 7.2 5.4 | 4.2 5.2 7.2 r.2 5.8', on: 'synth', under: 'both',
      verse: '8.2 6.2 4.2 4.2 6.4 r.4 | 7.2 5.2 3.2 5.2 1.4 r.4 | 6.2 3.2 3.2 6.2 8.4 r.4 | 9.2 7.2 5.2 4.2 5.8', chorus: '5.2 8.2 10.4 r.2 8.2 5.4 | 7.2 10.2 12.4 r.2 10.2 7.4 | 6.2 8.2 11.4 r.2 8.2 6.4 | 9.2 7.2 9.4 11.8' },
  ],
  // chiming guitars and a great deal of sighing
  lessissey: [
    { bpm: 104, key: 57, scale: 'maj', a: '1 2 6 4', b: '5 6 4 1', beat: ['motown', 'motown'], bass: ['x.xx.xx.x.xx.xx.', 'x.xx.xx.x.xx.xx.'], comp: [['jangle'], ['jangle', 'strum']], riff: '12.1 10.1 8.2 9.1 10.1 12.2 13.2 12.2 10.4 | 11.1 9.1 6.2 8.1 9.1 11.2 9.2 8.2 6.4', on: 'clean', under: 'both', sing: 0,
      verse: 'r.4 5.4 3.2 1.2 5.4 | r.4 6.4 4.2 2.2 6.4 | 8.6 6.2 3.8 | 4.4 6.4 1.8', chorus: '9.4 7.4 5.2 7.2 9.4 | 10.6 8.2 6.8 | 8.4 6.4 4.2 6.2 8.4 | 5.6 3.2 1.8' },
    { bpm: 126, key: 60, scale: 'maj', a: '1 4 1 5', b: '6 3 4 5', beat: ['skank', 'skank'], bass: [WALK, WALK], comp: [['offbeat'], ['offbeat', 'jangle']], riff: '5.2 8.2 10.4 9.2 8.2 5.4 | 4.2 6.2 8.4 7.2 6.2 4.4', on: 'strings', under: 'both', sing: 0,
      verse: '3.4 5.2 5.2 3.4 1.4 | 4.4 6.2 6.2 4.4 1.4 | 3.4 5.2 8.2 5.4 3.4 | 2.4 4.4 5.8', chorus: '8.4 6.2 8.2 10.4 8.4 | 7.4 5.2 7.2 3.8 | 6.4 4.2 6.2 8.4 6.4 | 7.4 5.4 2.8' },
    { bpm: 134, key: 61, scale: 'min', a: '1 3 7 4', b: '6 7 3 1', beat: ['rock', 'rock'], bass: [PUMP, PUMP], comp: [['strum', 'pad'], ['jangle', 'pad']], riff: '10.4 9.2 8.2 7.4 5.4 | 7.4 8.2 9.2 5.8', on: 'flute', under: 'both', sing: 0,
      verse: '5.4 5.4 3.4 1.4 | 3.4 5.4 7.8 | 7.4 7.4 4.4 2.4 | 4.6 3.2 1.8', chorus: '8.8 6.4 8.4 | 9.8 7.4 9.4 | 10.6 9.2 7.8 | 8.4 5.4 1.8' },
    { bpm: 112, key: 62, scale: 'maj', swing: 0.12, a: '4 5 3 6', b: '2 3 6 1', beat: ['soft', 'pop'], bass: [WALK, WALK], comp: [['jangle'], ['jangle', 'strum']], riff: '8.2 10.2 11.2 r.2 10.2 8.2 6.4 | 7.2 9.2 11.2 r.2 9.2 7.2 5.4', on: 'clean', under: 'both', sing: 0,
      verse: '6.6 4.2 6.4 8.4 | 7.6 5.2 7.8 | 5.6 3.2 5.4 7.4 | 6.4 3.4 1.8', chorus: '6.2 6.2 9.4 8.2 6.2 4.4 | 7.2 7.2 10.4 9.2 7.2 5.4 | 8.4 6.4 3.4 6.4 | 5.4 3.4 1.8' },
  ],
  // too many words, extremely tight trousers
  squirrels: [
    { bpm: 168, key: 54, scale: 'min', dirt: 0.8, a: '1 1 3 4', b: '6 7 1 3', beat: ['punk', 'punk'], bass: [PUMP, PUMP], comp: [['angular'], ['chug', 'angular']], riff: '1.2 3.2 1.2 4.2 1.2 3.2 5.2 3.2 | 1.2 3.2 1.2 7.2 5.2 4.2 3.4', on: 'fuzz', under: 'verse', sing: 0,
      verse: '5.2 5.1 5.1 5.2 4.2 3.2 5.2 r.4 | 5.2 5.1 5.1 5.2 7.2 5.2 3.2 r.4 | 7.2 7.1 7.1 7.2 5.2 3.2 5.2 r.4 | 4.2 4.2 6.2 4.2 1.8', chorus: '8.2 8.2 6.2 8.2 10.4 8.4 | 9.2 9.2 7.2 9.2 11.4 9.4 | 8.2 8.2 5.2 8.2 10.4 12.4 | 10.4 7.4 5.8' },
    { bpm: 162, key: 57, scale: 'min', dirt: 0.7, a: '1 7 6 1', b: '1 4 3 7', beat: ['march', 'punk'], bass: [FOUR, PUMP], comp: [['strum'], ['chug', 'angular']], riff: '8.2 8.2 5.2 8.2 r.2 10.2 9.2 8.2 | 8.2 8.2 5.2 8.2 r.2 7.2 5.4', on: 'lead', under: 'chorus', sing: 0,
      verse: '3.4 1.2 3.2 5.4 3.4 | 4.4 2.2 4.2 2.8 | 3.4 1.2 3.2 6.4 3.4 | 5.4 3.4 1.8', chorus: '8.4 8.2 7.2 5.4 8.4 | 6.4 6.2 5.2 4.4 6.4 | 7.4 7.2 5.2 3.4 7.4 | 9.4 7.4 4.8' },
    { bpm: 84, key: 53, scale: 'min', dirt: 1, swing: 0.1, a: '1 1 4 6', b: '1 3 6 5', beat: ['stomp', 'stomp'], bass: [PUSH, PUSH], comp: [[], ['ring']], riff: '1.3 r.1 6.2 5.1 4.1 r.2 3.2 4.2 1.2 | r.2 5.2 6.2 5.4 r.2 2.2 1.2', on: 'fuzz', under: 'both', sing: 0,
      verse: 'r.4 5.1 5.1 5.2 4.2 5.2 3.4 | r.4 5.1 5.1 7.2 5.2 3.2 1.4 | r.4 6.1 6.1 6.2 4.2 6.2 8.4 | 8.2 6.2 5.2 3.2 6.8', chorus: '8.6 10.2 8.8 | 10.6 9.2 7.8 | 8.4 6.2 8.2 10.8 | 9.4 7.4 5.8' },
    { bpm: 112, key: 59, scale: 'maj', dirt: 0.25, a: '1 3 4 5', b: '6 1 4 2', beat: ['pop', 'rock'], bass: [WALK, PUMP], comp: [['offbeat'], ['strum', 'angular']], riff: '10.2 8.2 r.2 10.2 12.2 r.2 10.4 | 9.2 7.2 r.2 9.2 11.2 r.2 9.4', on: 'clean', under: 'both', sing: 0,
      verse: '5.1 5.1 5.2 3.2 5.2 8.2 5.2 3.4 | 5.1 5.1 5.2 3.2 5.2 7.2 5.2 3.4 | 6.1 6.1 6.2 4.2 6.2 8.2 6.2 4.4 | 7.2 5.2 4.2 2.2 5.8', chorus: '10.4 8.2 6.2 8.4 r.4 | 10.4 8.2 5.2 8.4 r.4 | 11.4 8.2 6.2 8.4 6.4 | 9.4 6.4 4.8' },
  ],
  // for swaying to, with a lighter or a torch
  gallaghim: [
    { bpm: 86, key: 55, scale: 'dor', a: '4 1 5 7', b: '3 4 7 1', dirt: 0.2, swing: 0.12, beat: ['none', 'half'], bass: [LONG, PUSH], comp: [['strum'], ['strum', 'pad']], riff: '5.8 4.4 3.4 | 5.4 7.4 5.8', on: 'strings', under: 'both', sing: 0,
      verse: 'r.2 6.2 6.2 4.2 8.4 6.4 | 5.4 3.4 1.8 | r.2 7.2 7.2 5.2 9.4 7.4 | 4.4 2.4 7.8', chorus: '10.4 7.4 5.2 7.2 10.4 | 8.6 6.2 4.8 | 9.4 7.4 4.2 7.2 9.4 | 8.6 5.2 8.8' },
    { bpm: 82, key: 60, scale: 'maj', a: '4 1 2 5', b: '1 2 4 1', dirt: 0.3, beat: ['soft', 'half'], bass: [TWO, PUSH], comp: [['keys'], ['keys', 'strum', 'pad']], riff: '8.4 9.2 10.2 12.4 10.4 | 9.4 8.2 6.2 5.8', on: 'lead', under: 'chorus', sing: 0,
      verse: '6.4 4.2 6.2 8.4 6.4 | 5.4 3.2 5.2 3.8 | 4.4 2.2 4.2 6.4 4.4 | 7.6 6.2 5.8', chorus: '10.6 8.2 5.4 8.4 | 11.6 9.2 6.8 | 8.4 6.4 4.4 6.4 | 5.4 3.4 8.8' },
    { bpm: 92, key: 60, scale: 'maj', swing: 0.3, a: '1 6 2 4', b: '4 2 1 5', beat: ['none', 'shuffle'], bass: [TWO, WALK], comp: [['strum'], ['strum', 'keys']], riff: '3.4 5.4 8.4 6.4 | 4.4 6.4 5.8', on: 'organ', under: 'both', sing: 0,
      verse: '5.2 5.2 8.4 5.4 3.4 | 3.2 3.2 6.4 3.4 1.4 | 4.2 4.2 6.4 4.4 2.4 | 6.4 4.4 1.8', chorus: '8.4 6.4 4.4 6.4 | 9.4 6.4 4.8 | 5.4 8.4 10.6 8.2 | 9.4 7.4 5.8' },
    { bpm: 76, key: 57, scale: 'mix', a: '1 1 7 4', b: '1 5 4 7', dirt: 0.6, beat: ['none', 'half'], bass: [LONG, PUSH], comp: [['jangle', 'pad'], ['ring', 'strum', 'pad']], riff: '12.6 11.2 10.4 8.4 | 11.6 9.2 8.8', on: 'lead', under: 'chorus', sing: 0,
      verse: '5.6 3.2 1.8 | 5.4 8.4 5.8 | 4.6 2.2 7.8 | 6.4 4.4 1.8', chorus: '8.8 10.4 8.4 | 9.8 7.4 5.4 | 8.8 6.4 8.4 | 7.4 9.4 11.8' },
  ],
  // clever, twitchy and slightly out of breath
  freeze: [
    { bpm: 118, key: 57, scale: 'maj', a: '1 1 1 4', b: '4 1 5 1', beat: ['funk', 'funk'], bass: ['x..x..x.........', SYNC], comp: [['bubble'], ['bubble', 'stab', 'pad']], riff: '5.1 8.1 9.1 8.1 5.1 8.1 9.1 12.1 5.1 8.1 9.1 8.1 12.1 9.1 8.1 5.1 | 5.1 8.1 9.1 8.1 6.1 8.1 9.1 11.1 6.1 8.1 9.1 8.1 11.1 9.1 8.1 6.1', on: 'synth', under: 'verse', sing: 0,
      verse: '5.2 5.1 5.1 5.2 r.2 5.2 6.2 5.4 | r.4 3.2 3.2 5.2 3.2 1.4 | 5.2 5.1 5.1 5.2 r.2 8.2 6.2 5.4 | r.4 6.2 6.2 4.8', chorus: '8.6 6.2 4.4 6.4 | 5.6 3.2 1.8 | 9.6 7.2 5.4 7.4 | 8.4 5.4 3.8' },
    { bpm: 124, key: 57, scale: 'min', a: '1 1 4 3', b: '6 3 4 5', beat: ['pop', 'rock'], bass: ['x.x.x.x.x.x.X.x.', PUMP], comp: [['stab'], ['strum', 'stab']], riff: 'r.4 8.2 7.2 8.4 r.4 | r.4 9.2 8.2 5.4 r.4', on: 'clean', under: 'both', sing: 0,
      verse: 'r.4 3.2 3.2 5.2 3.2 1.4 | r.4 5.2 5.2 8.2 5.2 3.4 | r.4 4.2 4.2 6.2 4.2 1.4 | r.2 7.2 5.2 3.10', chorus: '10.4 8.4 6.8 | 10.4 12.4 7.8 | 8.2 8.2 r.2 8.2 6.2 r.2 4.4 | 7.4 5.4 9.8' },
    { bpm: 114, key: 62, scale: 'maj', a: '4 1 4 1', b: '6 4 1 5', beat: ['soft', 'pop'], bass: [WALK, WALK], comp: [['keys'], ['keys', 'jangle']], riff: '10.4 r.2 9.2 8.2 r.2 5.4 | 6.4 r.2 8.2 5.8', on: 'flute', under: 'both', sing: 0,
      verse: '1.4 4.4 6.2 4.6 | 5.4 3.4 1.8 | 4.4 6.4 8.2 6.6 | 5.4 8.4 3.8', chorus: '8.4 6.2 8.2 3.8 | 6.4 4.2 6.2 8.8 | 10.4 8.2 5.2 8.8 | 9.4 7.4 5.8' },
    { bpm: 106, key: 57, scale: 'dor', dirt: 0.2, a: '1 1 4 7', b: '3 4 1 1', beat: ['funk', 'four'], bass: [FUNK, FUNK], comp: [['stab', 'bubble'], ['stab', 'strum']], riff: '1.1 r.1 1.2 3.2 r.2 4.2 3.2 1.4 | r.2 5.2 7.2 5.2 8.4 r.4', on: 'brass', under: 'chorus', sing: 0,
      verse: '8.2 r.2 8.2 r.2 7.2 5.2 3.4 | r.4 5.2 5.2 3.4 1.4 | 8.2 r.2 8.2 r.2 6.2 4.2 1.4 | 7.4 9.4 4.8', chorus: '10.2 10.2 7.4 5.2 7.2 r.4 | 11.2 11.2 8.4 6.2 8.2 r.4 | 8.2 8.2 5.2 8.2 10.4 8.4 | r.8 8.2 5.2 1.4' },
  ],
};
const DEGREES = { maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], mix: [0, 2, 4, 5, 7, 9, 10], dor: [0, 2, 3, 5, 7, 9, 10] };
/** a step of the song's scale as a midi note */
export const noteOf = (s: Song, d: number) => s.key + DEGREES[s.scale][(((d - 1) % 7) + 7) % 7] + 12 * Math.floor((d - 1) / 7);
export interface Note { at: number; len: number; deg: number }
/** bars of notes, each knowing when in its bar it starts */
export const readTune = (t: string): Note[][] => t.split('|').map((bar) => { let at = 0; return bar.trim().split(/\s+/).flatMap((w) => { const [d, l] = w.split('.'), n = { at, len: +l, deg: +d }; at += +l; return d === 'r' ? [] : [n]; }); });
/** how fast people should dance to it: very quick songs are danced at half speed */
export const danceTempo = (s: Song) => (s.bpm > 150 ? s.bpm / 2 : s.bpm);
