import { showBanner, showToast } from '../../store/gameStore.ts';
import { sounds } from '../core/audio.ts';
import { TAU, randomRange } from '../core/math.ts';
import { isWaste } from '../world/plots.ts';
import { groundHeight, slopeAt, waterDepth } from '../world/terrain.ts';
import { currentSeason } from './calendar.ts';
import { burst } from './particles.ts';
import { addShake, player } from './player.ts';
import { quad } from './quad.ts';
import { hurtPlayer } from './survival.ts';
import { heroSays } from './voice.ts';

/** Оползни: корней нет, склон не держится, и камни катятся вниз. Бывают только на пустошах. */

export interface Rock {
  x: number; y: number; z: number;
  velocityX: number; velocityY: number; velocityZ: number;
  size: number;
  /** Сколько прокатился: по этому крутится. */
  rolled: number;
  yaw: number;
  /** Сколько ещё секунд лежать, прежде чем уйти в землю. */
  life: number;
  hit: boolean;
}

export const rocks: Rock[] = [];
export const MAX_ROCKS = 24;
const STEEP = 0.34;

let untilNext = 25;

export function updateLandslides(dt: number): void {
  untilNext -= dt * (currentSeason().id === 'spring' ? 2 : 1);
  if (untilNext < 0) {
    const start = findSlope();
    // Подходящего склона рядом нет: проверим ещё раз через пару секунд.
    untilNext = start ? randomRange(40, 80) : 3;
    if (start) startSlide(start.x, start.z);
  }
  for (const rock of rocks) roll(rock, dt);
  for (let i = rocks.length - 1; i >= 0; i--) if (rocks[i]!.life <= 0) rocks.splice(i, 1);
}

/** Ищет крутое место на пустоши выше игрока. */
function findSlope(): { x: number; z: number } | null {
  for (let attempt = 0; attempt < 14; attempt++) {
    const angle = randomRange(0, TAU);
    const distance = randomRange(12, 30);
    const x = player.x + Math.cos(angle) * distance;
    const z = player.z + Math.sin(angle) * distance;
    if (isWaste(x, z) && slopeAt(x, z) > STEEP && groundHeight(x, z) > player.y + 1.5) return { x, z };
  }
  return null;
}

export function startSlide(x: number, z: number): void {
  const y = groundHeight(x, z);
  showBanner('Оползень!');
  heroSays('landslide');
  showToast('Склон без корней не держится. Отойди в сторону!', 'warn');
  sounds.crash(1.6, { x, y, z });
  addShake(0.5);
  for (let i = 0; i < 9 && rocks.length < MAX_ROCKS; i++) {
    const rx = x + randomRange(-3.5, 3.5);
    const rz = z + randomRange(-3.5, 3.5);
    const size = randomRange(0.28, 0.75);
    rocks.push({
      x: rx, z: rz, y: groundHeight(rx, rz) + size, size, velocityX: 0, velocityY: randomRange(1, 3), velocityZ: 0,
      rolled: 0, yaw: randomRange(0, TAU), life: randomRange(14, 20), hit: false,
    });
  }
  burst(x, y + 0.4, z, { count: 40, color: [0xb39a6a, 0x9a7b54, 0xd9c8a4], size: 0.28, speed: 2.4, gravity: 1.2, life: 2.6, spread: 3, drag: 1 });
}

function roll(rock: Rock, dt: number): void {
  rock.life -= dt;
  const e = 0.6;
  const ground = groundHeight(rock.x, rock.z) + rock.size * 0.8;
  rock.velocityY -= 14 * dt;
  if (rock.y <= ground + 0.05) {
    // Склон толкает камень вниз, а ровная земля тормозит.
    rock.velocityX -= ((groundHeight(rock.x + e, rock.z) - groundHeight(rock.x - e, rock.z)) / (2 * e)) * 11 * dt;
    rock.velocityZ -= ((groundHeight(rock.x, rock.z + e) - groundHeight(rock.x, rock.z - e)) / (2 * e)) * 11 * dt;
    const drag = Math.exp(-dt * (waterDepth(rock.x, rock.z) > 0 ? 3 : 0.55));
    rock.velocityX *= drag;
    rock.velocityZ *= drag;
    rock.velocityY = rock.velocityY < -2.5 ? -rock.velocityY * 0.32 : 0;
    rock.y = ground;
  }
  rock.x += rock.velocityX * dt;
  rock.y += rock.velocityY * dt;
  rock.z += rock.velocityZ * dt;
  const speed = Math.hypot(rock.velocityX, rock.velocityZ);
  rock.rolled += (speed * dt) / rock.size;
  if (speed > 0.3) rock.yaw = Math.atan2(rock.velocityX, rock.velocityZ);
  if (speed > 2 && Math.random() < dt * 9) {
    burst(rock.x, rock.y - rock.size * 0.6, rock.z, { count: 2, color: [0xb39a6a, 0xd9c8a4], size: 0.14, speed: 0.8, gravity: 0.6, life: 1.1, spread: 0.3, drag: 1.2 });
  }
  if (rock.hit || speed < 2.5 || quad.riding) return;
  if (Math.hypot(rock.x - player.x, rock.y - player.y - 0.6, rock.z - player.z) < rock.size + 0.55) {
    rock.hit = true;
    hurtPlayer(8 + rock.size * 16, { x: rock.x - rock.velocityX, z: rock.z - rock.velocityZ });
    sounds.bonk();
  }
}

export function clearRocks(): void {
  rocks.length = 0;
}
