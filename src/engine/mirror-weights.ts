// An additional weight is typed once for a pair of mirror images, on the array that is shown. This moves a weight that was typed on the
// other array of a pair to the array shown. It is pure, and works on text, so it reads a file of an older version as well as a document.

import { isMirror } from './symmetry';
import type { ArraySource } from './types';

export interface WeightPair {
  front: string;
  rear: string;
}

export interface WeightMove {
  /** The mirror image the weight was typed on. */
  from: string;
  /** The array that is shown, which holds it now. */
  to: string;
  /** Each weight moved, such as "10 kg on the front pickup", in the slot it now holds. */
  parts: string[];
}

export interface SettledWeights {
  weights: WeightPair[];
  moved: WeightMove[];
  /** The names of the mirror images whose weight was dropped, because the array shown held a different one. */
  dropped: string[];
}

/** Whether the pickups change places across the mirror (the report names them left and right), or null when the pair cannot be read. */
export function swapsSides(a: ArraySource, b: ArraySource): boolean | null {
  try {
    return a.pickups.some((p) => p.side !== undefined) && isMirror(a, b);
  } catch {
    return null;
  }
}

const otherSide = (side: 'front' | 'rear'): 'front' | 'rear' => (side === 'front' ? 'rear' : 'front');

const nameOf = (s: ArraySource): string => (typeof s.name === 'string' ? s.name : '');

/**
 * `mirrors` maps each array shown to its mirror image, as findMirrors gives it. `held` is one pair of weights for each array.
 * Where only the mirror image of a pair held a weight, it moves to the array shown, with the front and rear pickups swapped when the
 * report names the pickups left and right, as the sheet did when it hid the mirror image. Where both held one and they differ, the array
 * shown wins and the other is dropped. The mirror image is left with none. A pair that cannot be read is left as it was.
 */
export function settleMirrorWeights(sources: readonly ArraySource[], mirrors: ReadonlyMap<number, number>, held: readonly WeightPair[]): SettledWeights {
  const weights = held.map((w) => ({ ...w }));
  const moved: WeightMove[] = [];
  const dropped: string[] = [];
  for (const [shown, mirror] of mirrors) {
    const a = sources[shown];
    const b = sources[mirror];
    const ours = weights[shown];
    const theirs = weights[mirror];
    if (!a || !b || !ours || !theirs) continue;
    const swap = swapsSides(a, b);
    if (swap === null) continue;
    const parts: string[] = [];
    let drops = false;
    for (const side of ['front', 'rear'] as const) {
      const typed = theirs[side];
      if (typed.trim() === '') continue;
      const target = swap ? otherSide(side) : side;
      if (ours[target].trim() === '') {
        ours[target] = typed;
        parts.push(`${typed.trim()} kg on the ${target} pickup`);
      } else if (ours[target].trim() !== typed.trim()) {
        drops = true;
      }
      theirs[side] = '';
    }
    if (parts.length > 0) moved.push({ from: nameOf(b), to: nameOf(a), parts });
    if (drops) dropped.push(nameOf(b));
  }
  return { weights, moved, dropped };
}

const names = (list: readonly string[]): string => {
  const shown = list.slice(0, 4).map((n) => n.slice(0, 40) || 'an array');
  return list.length > shown.length ? `${shown.join(', ')} and ${list.length - shown.length} more` : shown.join(', ');
};

/** What the person is told when weights moved: whose, where to, and that the loads on the sheet have changed. Blank when none moved. */
export function movedWeightsText(moved: readonly WeightMove[]): string {
  if (moved.length === 0) return '';
  const list = moved.slice(0, 4).map((m) => `${m.from.slice(0, 40) || 'an array'} to ${m.to.slice(0, 40) || 'an array'} (${m.parts.join(', ')})`);
  const more = moved.length > list.length ? ` and ${moved.length - list.length} more` : '';
  return `An additional weight typed on a mirror image that was not shown has moved to the array shown: ${list.join('; ')}${more}. A weight is now typed once and applies to both sides, so the loads and total weights of these arrays on the sheet have changed.`;
}

/** What the person is told when a weight was dropped. Blank when none was. */
export function droppedWeightsText(dropped: readonly string[]): string {
  if (dropped.length === 0) return '';
  return `The two arrays of a mirrored pair held different additional weights. The array shown keeps its own, and the weight typed on its mirror image was dropped (${names(dropped)}).`;
}
