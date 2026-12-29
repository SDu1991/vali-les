import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { useGameStore } from '../store/gameStore.ts';

/** Следит за частотой кадров и понижает качество, если устройство не справляется. */
export function AdaptiveQuality() {
  const sample = useRef({ frames: 0, seconds: 0 });

  useFrame((_, delta) => {
    const current = sample.current;
    current.frames++;
    current.seconds += delta;
    if (current.seconds < 2.5) return;
    const fps = current.frames / current.seconds;
    current.frames = current.seconds = 0;
    const { screen, quality } = useGameStore.getState();
    if (screen !== 'play' || document.hidden) return;
    const tooSlow = fps < (quality < 2 ? 40 : 30);
    if (tooSlow && quality < 3) useGameStore.setState({ quality: quality + 1 });
  });
  return null;
}
