/** Игровое время. Стоит на месте, пока открыто окно или меню паузы. */
export const clock = { time: 0 };

let pending: { at: number; run: () => void }[] = [];

/** Как setTimeout, но в игровом времени: на паузе отсчёт останавливается. */
export function later(seconds: number, run: () => void): void {
  pending.push({ at: clock.time + seconds, run });
}

export function advanceClock(dt: number): void {
  clock.time += dt;
  if (!pending.length) return;
  const ready = pending.filter((p) => p.at <= clock.time);
  if (!ready.length) return;
  pending = pending.filter((p) => p.at > clock.time);
  ready.forEach((p) => p.run());
}

export function clearPending(): void {
  pending = [];
}
