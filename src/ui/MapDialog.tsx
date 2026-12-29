import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { NEIGHBOURS } from '../data/neighbours.ts';
import { PLACES, type PlaceKind } from '../data/places.ts';
import { SPECIES } from '../data/species.ts';
import { ZONES } from '../data/zones.ts';
import { groundMap } from '../game/world/groundMap.ts';
import { isStanding, trees } from '../game/world/forest.ts';
import { PLOTS, PLOTS_WIDTH, shown } from '../game/world/plots.ts';
import { WORLD_HALF, zoneAt } from '../game/world/terrain.ts';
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

/** Значок постройки: домик, вышка или вопрос. */
function drawPlace(context: CanvasRenderingContext2D, kind: PlaceKind, x: number, y: number, seen: boolean): void {
  context.save();
  context.translate(x, y);
  context.lineWidth = 5;
  context.strokeStyle = colors.fir;
  context.fillStyle = seen ? '#ffd98a' : '#dfe6da';
  context.beginPath();
  if (!seen) context.arc(0, 0, 14, 0, 7);
  else if (kind === 'cabin') {
    for (const [px, py] of [[-17, 0], [0, -18], [17, 0], [11, 0], [11, 15], [-11, 15], [-11, 0]] as const) context.lineTo(px, py);
  } else if (kind === 'cave') {
    // Арка входа.
    context.moveTo(-16, 15);
    context.lineTo(-16, 0);
    context.arc(0, 0, 16, Math.PI, 0);
    context.lineTo(16, 15);
  } else if (kind === 'shipyard') {
    // Кораблик, но для всех это просто сарай.
    for (const [px, py] of [[-20, -4], [-8, -4], [-8, -16], [8, -16], [8, -4], [20, -4], [12, 13], [-12, 13]] as const) context.lineTo(px, py);
  } else {
    const s = kind === 'tower' ? 1 : 0.72;
    for (const [px, py] of [[-12, -20], [12, -20], [12, -5], [7, -5], [12, 17], [-12, 17], [-7, -5], [-12, -5]] as const) context.lineTo(px * s, py * s);
  }
  context.closePath();
  context.stroke();
  context.fill();
  if (seen && kind === 'cave') {
    context.beginPath();
    context.moveTo(-8, 15);
    context.arc(0, 2, 8, Math.PI, 0);
    context.lineTo(8, 15);
    context.fillStyle = colors.fir;
    context.fill();
  }
  if (!seen) {
    context.fillStyle = colors.fir;
    context.textAlign = 'center';
    context.font = '22px "Russo One", sans-serif';
    context.fillText('?', 0, 8);
  }
  context.restore();
}

type MapMode = 'forests' | 'places';

/** zoom: во сколько раз картинка на экране меньше холста. Подписи увеличиваем, чтобы их можно было прочитать. */
function drawMap(context: CanvasRenderingContext2D, mode: MapMode, zoom: number): void {
  const readable = (size: number, onScreen: number): number => Math.round(Math.max(size, onScreen * zoom));
  const tiny = zoom > 2.4;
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
    if (mode === 'places') return;
    const [x, z] = LABELS[i]!;
    const seen = save.seenZones[i];
    label(seen ? zone.name : tiny ? '?' : 'Неизвестный лес', toPixel(x), toPixel(z), title(readable(32, 11)), seen ? '#fff' : '#c9d2cb');
    if (!seen || tiny) return;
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
  // Лесные постройки. Где не был, там вопрос, если этот лес уже знаком.
  PLACES.forEach((place, i) => {
    const seen = save.seenPlaces[i] || (place.kind === 'cave' && save.artifacts.minerMap);
    if (!seen && !save.seenZones[zoneAt(place.x, place.z)]) return;
    drawPlace(context, place.kind, toPixel(place.x), toPixel(place.z), Boolean(seen));
    if (mode === 'places' && seen && place.kind !== 'stand') label(place.name, toPixel(place.x), toPixel(place.z) + (place.kind === 'tower' ? -28 : readable(27, 10) + 17), `600 ${readable(27, 10)}px "Rubik Variable", sans-serif`, '#ffe3b0');
  });
  dot(0, 0, colors.leaf, 15);
  label('Двор', toPixel(0), toPixel(-16), title(30), colors.leaf);
  for (const { id, name, x, z } of NEIGHBOURS) {
    if (id === 'kuzmich') continue; // Кузьмич сидит во дворе.
    dot(x, z, '#c9b8ff', 11);
    if (mode === 'places') continue;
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
  const [mode, setMode] = useState<MapMode>('forests');
  return (
    <GameDialog title="Карта леса">
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'center', mb: 1.5 }}>
        <Chip sx={{ height: 40, borderRadius: 5 }} label="Леса" color={mode === 'forests' ? 'primary' : 'default'} onClick={() => setMode('forests')} />
        <Chip sx={{ height: 40, borderRadius: 5 }} label="Избы, вышки, пещеры" color={mode === 'places' ? 'primary' : 'default'} onClick={() => setMode('places')} />
      </Stack>
      <MapCanvas mode={mode} />
    </GameDialog>
  );
}

/** Отдельный компонент нужен, чтобы рисовать уже после того, как окно MUI появилось на странице. */
function MapCanvas({ mode }: { mode: MapMode }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  /** Нажатие приближает место под пальцем, второе показывает всю карту. */
  const toggle = (event: MouseEvent<HTMLCanvasElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    setNear(!near);
    requestAnimationFrame(() => {
      const view = frame.current;
      if (view) view.scrollTo(x * view.scrollWidth - view.clientWidth / 2, y * view.scrollHeight - view.clientHeight / 2);
    });
  };

  useEffect(() => {
    const context = ref.current?.getContext('2d');
    if (context) drawMap(context, mode, SIZE / Math.max(1, ref.current!.clientWidth));
  }, [mode, near]);
  return (
    <>
      <Box
        ref={frame}
        sx={{
          width: '100%', maxWidth: 'min(640px, max(300px, calc(100dvh - 170px)))', aspectRatio: '1', mx: 'auto', overflow: near ? 'auto' : 'hidden',
          borderRadius: '14px', overscrollBehavior: 'contain', touchAction: near ? 'pan-x pan-y' : 'manipulation',
        }}
      >
        <canvas
          ref={ref} width={SIZE} height={SIZE} aria-label="Карта леса" onClick={toggle}
          style={{ width: near ? '240%' : '100%', display: 'block', cursor: near ? 'zoom-out' : 'zoom-in' }}
        />
      </Box>
      <Typography variant="body2" sx={{ textAlign: 'center', mt: 1, color: 'text.secondary' }}>
        {near ? 'Нажми ещё раз, чтобы увидеть всю карту' : 'Нажми на карту, чтобы приблизить'}
      </Typography>
    </>
  );
}
