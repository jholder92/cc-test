// The laptops on the reception desk. Whoever sits down lifts the lid, so the desk and the person have to agree on where it is.
const ease = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
/** seconds it takes to open up on arriving, and to shut on leaving */
export const LID_OPEN = 1.6, LID_SHUT = 1.25;
export const lidOpening = (t: number) => ease((t - 0.45) / 0.8), lidShutting = (t: number) => 1 - ease((t - 0.3) / 0.65);
/** how far the lid goes back, its length, and where the hinge is: height, and depth into the desk */
export const LID_BACK = 1.88, LID_LEN = 0.235, HINGE_Y = 1.069, HINGE_Z = 1.375;
/** the staff side of the desk is this far in, so the hinge is this far in front of whoever is working there */
export const HINGE_AHEAD = HINGE_Z - 0.8;
