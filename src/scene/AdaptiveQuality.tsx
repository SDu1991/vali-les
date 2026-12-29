import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import { useGameStore } from '../store/gameStore.ts';

/** Плотность пикселей: выше 1.6 разницы почти не видно, а работы видеокарте вдвое больше. */
export const BEST_DPR = Math.min(window.devicePixelRatio, 1.6);
/** Ниже этой чёткости не опускаемся: лучше упростить дальний лес. */
const WORST_DPR = Math.min(BEST_DPR, 0.8);
const STEP = 0.86;
/** Кадр длиннее этого значит меньше 57 кадров в секунду, мс. */
const TOO_LONG = 17.6;
/** Сколько секунд измеряем и сколько ждём, прежде чем снова попробовать чётче. */
const SAMPLE = 0.8;
const PATIENCE = 12;

/**
 * Держит 60 кадров в секунду. Если устройство не успевает, сначала незаметно снижает чёткость,
 * и только потом, если не помогло, упрощает дальние предметы. Когда силы есть, возвращает обратно.
 */
export function AdaptiveQuality() {
  const setDpr = useThree((state) => state.setDpr);
  const state = useRef({ frames: [] as number[], seconds: 0, calm: 0, dpr: BEST_DPR, wait: PATIENCE, skip: 3 });

  useFrame((_, delta) => {
    const s = state.current;
    const { screen, quality } = useGameStore.getState();
    if (screen !== 'play' || document.hidden) {
      s.frames.length = s.seconds = 0;
      s.skip = 1;
      return;
    }
    // Первые секунды после паузы и редкие подвисания вкладки не считаем.
    if (delta > 0.25) return;
    s.frames.push(delta * 1000);
    s.seconds += delta;
    if (s.seconds < SAMPLE) return;
    // Берём медиану: одиночный рывок не должен портить картинку.
    const typical = s.frames.sort((a, b) => a - b)[s.frames.length >> 1]!;
    s.frames.length = s.seconds = 0;
    if (s.skip > 0) {
      s.skip--;
      return;
    }

    if (typical > TOO_LONG) {
      // Недавнее улучшение не удалось: в следующий раз ждём дольше.
      if (s.calm < 0) s.wait = Math.min(120, s.wait * 2);
      s.calm = 0;
      s.skip = 1;
      if (s.dpr > WORST_DPR + 0.01) setDpr((s.dpr = Math.max(WORST_DPR, s.dpr * (typical > 26 ? STEP * STEP : STEP))));
      else if (quality < 3) useGameStore.setState({ quality: quality + 1 });
      return;
    }
    s.calm += SAMPLE;
    if (s.calm < s.wait) return;
    if (quality > 0) useGameStore.setState({ quality: quality - 1 });
    else if (s.dpr < BEST_DPR - 0.01) setDpr((s.dpr = Math.min(BEST_DPR, s.dpr / STEP)));
    else return;
    // Отрицательное спокойствие: проверяем, выдержит ли устройство.
    s.calm = -SAMPLE * 4;
  });
  return null;
}
