import Box from '@mui/material/Box';
import { useEffect, useRef } from 'react';
import { PLACES } from '../data/places.ts';
import { SP } from '../data/species.ts';
import { groundMap } from '../game/world/groundMap.ts';
import { forEachTreeNear, isStanding } from '../game/world/forest.ts';
import { WORLD_HALF } from '../game/world/terrain.ts';
import { NEIGHBOURS } from '../data/neighbours.ts';
import { YARD } from '../game/world/yard.ts';
import { openDialog } from '../game/systems/game.ts';
import { guide } from '../game/systems/hud.ts';
import { tunnels } from '../game/world/caves.ts';
import { cave } from '../game/systems/caves.ts';
import { player } from '../game/systems/player.ts';
import { quad } from '../game/systems/quad.ts';
import { cart } from '../game/systems/wheelbarrow.ts';
import { session } from '../game/systems/session.ts';
import { world } from '../store/worldStore.ts';
import { useGameStore } from '../store/gameStore.ts';
import { colors } from '../theme.ts';

const SIZE = 224;
const CENTER = SIZE / 2;
/** Пикселей на метр. */
const ZOOM = 1.7;

function drawMinimap(context: CanvasRenderingContext2D): void {
  context.save();
  context.beginPath();
  context.arc(CENTER, CENTER, CENTER, 0, 7);
  context.clip();
  context.fillStyle = '#7d7a74';
  context.fillRect(0, 0, SIZE, SIZE);
  // Карта вращается вокруг игрока, вверху всегда то, что перед ним.
  context.translate(CENTER, CENTER);
  context.rotate(player.yaw);
  context.scale(ZOOM, ZOOM);
  if (cave.inside) {
    drawTunnels(context);
    context.restore();
    drawArrow(context);
    return;
  }
  context.drawImage(groundMap, -(player.x + WORLD_HALF), -(player.z + WORLD_HALF));
  context.fillStyle = 'rgba(16, 45, 24, 0.6)';
  forEachTreeNear(player.x, player.z, 62, (tree) => {
    if (!isStanding(tree)) return;
    const size = tree.species === SP.grandpa ? 6 : tree.radius > 0.8 ? 2.6 : 1.35;
    context.beginPath();
    context.arc(tree.x - player.x, tree.z - player.z, size, 0, 7);
    context.fill();
  });
  context.restore();

  const sin = Math.sin(player.yaw);
  const cos = Math.cos(player.yaw);
  /** Точка на карте. keepOnEdge оставляет её на краю, если место далеко. */
  const dot = (x: number, z: number, color: string, size: number, keepOnEdge = false): void => {
    const dx = x - player.x;
    const dz = z - player.z;
    let u = (dx * cos - dz * sin) * ZOOM;
    let v = (dx * sin + dz * cos) * ZOOM;
    const length = Math.hypot(u, v);
    if (length > 98) {
      if (!keepOnEdge) return;
      u *= 98 / length;
      v *= 98 / length;
    }
    context.fillStyle = color;
    context.strokeStyle = colors.fir;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(CENTER + u, CENTER + v, size, 0, 7);
    context.fill();
    context.stroke();
  };
  const { seenPlaces, artifacts } = session.save;
  PLACES.forEach(({ x, z, kind }, i) => {
    // Компас чует места вокруг и держит их на краю карты.
    const near = Math.hypot(x - player.x, z - player.z);
    if (artifacts.compass ? near < 230 : seenPlaces[i] || near < 62) {
      dot(x, z, seenPlaces[i] ? '#ffd98a' : '#dfe6da', kind === 'stand' ? 5 : 7, Boolean(artifacts.compass) && !seenPlaces[i]);
    }
  });
  for (const item of world().loose) dot(item.position.x, item.position.z, '#fff', 4);
  dot(YARD.shop.x, YARD.shop.z + 2, colors.leaf, 7);
  dot(YARD.sawmill.x, YARD.sawmill.z + 2, colors.saw, 7);
  if (Math.hypot(player.x, player.z) > 60) dot(0, 0, colors.birch, 9, true);
  if (session.save.gear.wheelbarrow && !cart.held) dot(cart.x, cart.z, '#86b98a', 7, true);
  if (session.save.gear.quad && !quad.riding) dot(quad.x, quad.z, '#f08a7a', 8, true);
  for (const { x, z } of NEIGHBOURS) dot(x, z, '#c9b8ff', 7);
  if (guide.goal.place) dot(guide.goal.place.x, guide.goal.place.z, colors.leaf, 9, true);

  drawArrow(context);
}

/** Схема ходов вокруг игрока: чем ярче ход, тем ближе он по высоте. */
function drawTunnels(context: CanvasRenderingContext2D): void {
  context.fillStyle = '#1b2226';
  context.fillRect(-CENTER, -CENTER, SIZE, SIZE);
  context.lineCap = 'round';
  for (const { a, b, rough } of tunnels) {
    const level = Math.min(Math.abs(a.y - player.y), Math.abs(b.y - player.y));
    context.strokeStyle = rough ? '#b9a48a' : '#ffd98a';
    context.globalAlpha = level < 6 ? 1 : level < 12 ? 0.55 : 0.28;
    context.lineWidth = Math.min(a.r, b.r) * 1.7;
    context.beginPath();
    context.moveTo(a.x - player.x, a.z - player.z);
    context.lineTo(b.x - player.x, b.z - player.z);
    context.stroke();
    context.fillStyle = context.strokeStyle;
    for (const { x, z, r } of [a, b]) {
      if (r < 3.5) continue;
      context.beginPath();
      context.arc(x - player.x, z - player.z, r * 0.9, 0, 7);
      context.fill();
    }
  }
  context.globalAlpha = 1;
}

function drawArrow(context: CanvasRenderingContext2D): void {
  context.strokeStyle = colors.fir;
  context.lineWidth = 3;
  context.fillStyle = '#fff';
  context.beginPath();
  context.moveTo(CENTER, CENTER - 14);
  context.lineTo(CENTER + 10, CENTER + 10);
  context.lineTo(CENTER, CENTER + 4);
  context.lineTo(CENTER - 10, CENTER + 10);
  context.closePath();
  context.fill();
  context.stroke();
}

/** size: сторона круга, lowSize: она же на низком экране, px. */
export function Minimap({ size = 112, lowSize = 90 }: { size?: number; lowSize?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const playing = useGameStore((s) => s.screen === 'play');

  useEffect(() => {
    const context = ref.current?.getContext('2d');
    if (!context || !playing) return;
    drawMinimap(context);
    const timer = setInterval(() => drawMinimap(context), 70);
    return () => clearInterval(timer);
  }, [playing]);

  return (
    <Box
      component="button" type="button" aria-label="Открыть карту" tabIndex={-1}
      onClick={() => openDialog('map')}
      sx={{
        width: size, height: size, p: 0, borderRadius: '50%', overflow: 'hidden', cursor: 'pointer',
        border: `3px solid ${colors.fir}`, bgcolor: colors.fir,
        '@media (max-height: 480px), (max-width: 319px)': { width: lowSize, height: lowSize },
      }}
    >
      <canvas ref={ref} width={SIZE} height={SIZE} style={{ width: '100%', height: '100%', display: 'block' }} />
    </Box>
  );
}
