import { useFrame, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { bindInput } from '../game/core/input.ts';
import { handleKey, initGame, pause, updateGame } from '../game/systems/game.ts';
import { renderThumbnails } from '../game/models/thumbnails.ts';
import { useGameStore } from '../store/gameStore.ts';
import { FRAME_ORDER } from './frameOrder.ts';

/** Самый длинный шаг. Если вкладка подвисла, мир не «прыгнет» сразу на секунду. */
const MAX_STEP = 0.05;

/** Связывает движок с кадрами React Three Fiber. Сам ничего не рисует. */
export function GameLoop() {
  const canvas = useThree((state) => state.gl.domElement);

  useEffect(() => bindInput(canvas, { onKey: handleKey, onPause: pause }), [canvas]);

  useEffect(() => {
    if (useGameStore.getState().screen !== 'loading') return;
    useGameStore.setState({ thumbnails: renderThumbnails() });
    initGame();
  }, []);

  // В режиме разработки сцену и рендерер видно из консоли браузера: удобно мерить скорость.
  const three = useThree((state) => state.get);
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { three });
  }, [three]);

  useFrame((_, delta) => updateGame(Math.min(delta, MAX_STEP)), FRAME_ORDER.game);
  return null;
}
