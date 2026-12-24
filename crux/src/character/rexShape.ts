// The T. rex in numbers: where each bone starts in the pose it is modelled in. blender/rex.py holds the
// same list, in the same order.
export const HEAD = 1.2, PIVOT = [0, 2.72, 1.86] as const;
/** the head is modelled life size and then made a size bigger, from the back of the skull forwards */
const big = (p: [number, number, number]): [number, number, number] => [p[0] * HEAD, PIVOT[1] + (p[1] - PIVOT[1]) * HEAD, PIVOT[2] + (p[2] - PIVOT[2]) * HEAD];
const side = (s: number, k: string): [string, [number, number, number]][] => [['thigh' + k, [s * 0.36, 1.7, 0.02]], ['shin' + k, [s * 0.42, 1.1, 0.42]], ['shank' + k, [s * 0.42, 0.52, -0.12]], ['foot' + k, [s * 0.42, 0.13, 0.16]], ['arm' + k, [s * 0.33, 1.78, 1.12]], ['hand' + k, [s * 0.43, 1.55, 1.12]], ['lid' + k, big([s * 0.235, 2.955, 2.2])]];
export const BONES: [string, [number, number, number]][] = [
  ['hips', [0, 1.8, 0]], ['chest', [0, 1.92, 0.72]], ['neck', [0, 2.12, 1.25]], ['nape', [0, 2.46, 1.58]], ['head', big([0, 2.76, 1.86])], ['jaw', big([0, 2.6, 1.98])], ['tongue', big([0, 2.5, 2.16])],
  ['tail1', [0, 1.8, -0.55]], ['tail2', [0, 1.82, -1.05]], ['tail3', [0, 1.86, -1.55]], ['tail4', [0, 1.91, -2.05]], ['tail5', [0, 1.96, -2.5]], ['tail6', [0, 2.0, -2.95]], ...side(-1, 'L'), ...side(1, 'R'),
];
export const BONE: Record<string, number> = Object.fromEntries(BONES.map(([n], i) => [n, i]));
/** The body as a line on the floor, from the tip of the tail to the nose: the length of each stretch, and which point is the hips. */
export const PLACE = {
  LINKS: [0.5, 0.45, 0.45, 0.5, 0.5, 0.5, 0.55, 1.25, 0.61, 1.35], HIP: 7, TAIL: 3.45, NOSE: 3.2,
  /** good places for a dart, on the side facing the gun: the bone, and where on it */
  FLANK: [['hips', [0.47, 1.98, 0.02]], ['chest', [0.44, 1.98, 0.62]], ['tail1', [0.35, 1.92, -0.72]], ['hips', [0.36, 2.2, -0.12]], ['chest', [0.4, 1.74, 0.78]]] as [string, [number, number, number]][],
};
