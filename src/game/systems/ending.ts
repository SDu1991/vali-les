import { sounds } from '../core/audio.ts';
import { later } from '../core/clock.ts';
import { randomRange } from '../core/math.ts';
import { openDialog } from './game.ts';
import { burst } from './particles.ts';
import { player } from './player.ts';
import { commit, session } from './session.ts';

/** Игрок поднял золотой жёлудь Деда-Дуба. */
export function finishGame(): void {
  session.save.finished = true;
  sounds.find();
  sounds.buy();
  for (let i = 0; i < 8; i++) {
    burst(player.x + randomRange(-2, 2), player.y + 3, player.z + randomRange(-2, 2), {
      count: 12, color: [0xffd98a, 0xffab74, 0xf6f3ec], size: 0.09, speed: 4, gravity: 4,
      life: 3, flat: true, drag: 0.8,
    });
  }
  commit();
  later(1.5, () => openDialog('ending'));
}
