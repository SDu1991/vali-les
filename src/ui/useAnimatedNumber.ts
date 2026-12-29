import { useEffect, useRef, useState } from 'react';

/** Плавно докручивает число до нового значения, как счётчик денег. */
export function useAnimatedNumber(target: number): number {
  const [shown, setShown] = useState(target);
  const current = useRef(target);

  useEffect(() => {
    let frame = 0;
    const step = (): void => {
      const difference = target - current.current;
      current.current = Math.abs(difference) < 1 ? target : current.current + difference * 0.14;
      setShown(current.current);
      if (current.current !== target) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return shown;
}
