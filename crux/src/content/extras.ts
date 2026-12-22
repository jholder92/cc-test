// Shapes that both the model and whoever is using it need to agree on.
import { smooth } from '../util/math';
/** the slide: tower from 0 to x0, then down to x1 */
export const SLIDE = { x0: 1.15, x1: 4.75, top: 2.02, end: 0.3 };
export const slideY = (x: number) => SLIDE.end + (SLIDE.top - SLIDE.end) * (1 - smooth((x - SLIDE.x0) / (SLIDE.x1 - SLIDE.x0 - 0.75)));
/** the treadwall: face depth and the belt's visible run */
export const TREAD = { z: 0.44, y0: 0.34, y1: 2.86, speed: 0.34 };
