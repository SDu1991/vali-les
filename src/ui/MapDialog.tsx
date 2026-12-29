import { useEffect, useRef } from 'react';
import { NEIGHBOURS } from '../data/neighbours.ts';
import { SPECIES } from '../data/species.ts';
import { ZONES } from '../data/zones.ts';
import { groundMap } from '../game/world/groundMap.ts';
import { isStanding, trees } from '../game/world/forest.ts';
import { PLOTS, PLOTS_WIDTH, shown } from '../game/world/plots.ts';
import { WORLD_HALF } from '../game/world/terrain.ts';
import { player } from '../game/systems/player.ts';
import { quad } from '../game/systems/quad.ts';
import { cart } from '../game/systems/wheelbarrow.ts';
import { session } from '../game/systems/session.ts';
import { colors } from '../theme.ts';
import { GameDialog } from './GameDialog.tsx';

const SIZE = 1280;
const SCALE = SIZE / (WORLD_HALF * 2);
const toPixel = (meters: number): number => (meters + WORLD_HALF) * SCALE;

/** Где подписать каждый лес, в метрах. Порядок как в ZONES. */
const LABELS: [x: number, z: number][] = [
  [0, 62], [196, 2], [20, 200], [-200, 2], [0, -222], [172, -136], [-172, -136],
  [96, -440], [396, 78], [64, 440], [-392, 78],
];

function drawMap(context: CanvasRenderingContext2D): void {
  const { save } = session;
  context.drawImage(groundMap, 0, 0, SIZE, SIZE);
  // Пустоши видны рыжими пятнами.
  const plot = (PLOTS_WIDTH / PLOTS) * SCALE;
  shown.forEach((waste, i) => {
    if (waste < 0.3) return;
    context.fillStyle = `rgba(150, 84, 40, ${waste * 0.6})`;
    context.fillRect((i % PLOTS) * plot, Math.floor(i / PLOTS) * plot, plot, plot);
  });
  context.fillStyle = 'rgba(20, 45, 26, 0.42)';
  for (const tree of trees) {
    if (isStanding(tree) && tree.id % 2 === 0) {
      context.fillRect(toPixel(tree.x) - 2, toPixel(tree.z) - 2, 4, 4);
    }
  }

  context.textAlign = 'center';
  context.lineJoin = 'round';
  const label = (text: string, x: number, y: number, font: string, color = '#fff'): void => {
    context.font = font;
    context.lineWidth = 9;
    context.strokeStyle = colors.fir;
    context.strokeText(text, x, y);
    context.fillStyle = color;
    context.fillText(text, x, y);
  };
  const title = (size: number): string => `${size}px "Russo One", sans-serif`;

  ZONES.forEach((zone, i) => {
    const [x, z] = LABELS[i]!;
    const seen = save.seenZones[i];
    label(seen ? zone.name : 'Неизвестный лес', toPixel(x), toPixel(z), title(32), seen ? '#fff' : '#c9d2cb');
    if (!seen) return;
    const names = zone.mix
      .filter(([, share]) => share > 0.08)
      .map(([species]) => SPECIES[species]!.name)
      .join(', ');
    label(names, toPixel(x), toPixel(z) + 28, '22px "Rubik Variable", sans-serif');
  });

  const dot = (x: number, z: number, color: string, radius: number): void => {
    context.beginPath();
    context.arc(toPixel(x), toPixel(z), radius, 0, 7);
    context.fillStyle = color;
    context.fill();
    context.lineWidth = 5;
    context.strokeStyle = colors.fir;
    context.stroke();
  };
  dot(0, 0, colors.leaf, 15);
  label('Двор', toPixel(0), toPixel(-16), title(30), colors.leaf);
  for (const { id, name, x, z } of NEIGHBOURS) {
    if (id === 'kuzmich') continue; // Кузьмич сидит во дворе.
    dot(x, z, '#c9b8ff', 11);
    // Подписи отодвигаем от двора, чтобы они не налезали на названия лесов.
    label(name, toPixel(x + Math.sign(x) * 34), toPixel(z < 0 ? z - 14 : z + 34), title(26), '#e6dcff');
  }
  if (save.gear.wheelbarrow) {
    dot(cart.x, cart.z, '#86b98a', 11);
    label('Тачка', toPixel(cart.x), toPixel(cart.z + 20), title(26));
  }
  if (save.gear.quad) {
    dot(quad.x, quad.z, '#f08a7a', 12);
    label('Квадроцикл', toPixel(quad.x), toPixel(quad.z + 20), title(26));
  }

  // Стрелка игрока.
  context.save();
  context.translate(toPixel(player.x), toPixel(player.z));
  context.rotate(-player.yaw);
  context.beginPath();
  context.moveTo(0, -28);
  context.lineTo(18, 20);
  context.lineTo(0, 10);
  context.lineTo(-18, 20);
  context.closePath();
  context.fillStyle = colors.saw;
  context.fill();
  context.lineWidth = 5;
  context.strokeStyle = '#fff';
  context.stroke();
  context.restore();
}

export function MapDialog() {
  return (
    <GameDialog title="Карта леса">
      <MapCanvas />
    </GameDialog>
  );
}

/** Отдельный компонент нужен, чтобы рисовать уже после того, как окно MUI появилось на странице. */
function MapCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = ref.current?.getContext('2d');
    if (context) drawMap(context);
  }, []);
  return (
    <canvas
      ref={ref} width={SIZE} height={SIZE} aria-label="Карта леса"
      style={{ width: '100%', maxWidth: 640, display: 'block', margin: 'auto', borderRadius: 14 }}
    />
  );
}
