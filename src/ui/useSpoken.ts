import { useEffect } from 'react';
import { hush, say } from '../game/systems/voice.ts';

/** Произносит реплику, когда она появилась в окне. Прежняя замолкает. turn меняется, если ту же фразу надо повторить. */
export function useSpoken(id: string | null, turn = 0): void {
  useEffect(() => {
    if (!id) return;
    const timer = setTimeout(() => sayNow(id), 60);
    return () => clearTimeout(timer);
  }, [id, turn]);
}

export function sayNow(id: string): void {
  hush();
  say(id);
}
