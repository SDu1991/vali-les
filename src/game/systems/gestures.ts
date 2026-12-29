import type { SupplyId } from '../../data/survival.ts';
import { clock } from '../core/clock.ts';

/** Жесты левой руки: дотянуться, поесть, попить, наточить топор. Показывает их scene/Hands.tsx. */

export type GestureKind = 'reach' | 'eat' | 'drink' | 'heal' | 'sharpen' | 'pour' | 'reload';

const DURATION: Record<GestureKind, number> = {
  reach: 0.55, eat: 1.15, drink: 1.2, heal: 1.2, sharpen: 1.5, pour: 1.3, reload: 1.7,
};

export const gesture = { kind: null as GestureKind | null, item: null as SupplyId | null, start: -9 };

export function startGesture(kind: GestureKind, item: SupplyId | null = null): void {
  gesture.kind = kind;
  gesture.item = item;
  gesture.start = clock.time;
}

/** Насколько жест выполнен, 0…1. −1, если руки свободны. */
export function gestureProgress(): number {
  if (!gesture.kind) return -1;
  const t = (clock.time - gesture.start) / DURATION[gesture.kind];
  if (t >= 1) {
    gesture.kind = null;
    return -1;
  }
  return Math.max(0, t);
}

/** Обе руки заняты: рубить пока нельзя. */
export const areHandsBusy = (): boolean =>
  gestureProgress() >= 0 && (gesture.kind === 'sharpen' || gesture.kind === 'pour' || gesture.kind === 'reload');
