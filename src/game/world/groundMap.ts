import { ZONE, ZONES } from '../../data/zones.ts';
import { lerp, noise, smoothstep } from '../core/math.ts';
import { PLAY_RADIUS, WORLD_HALF, distanceToPath, groundHeight, waterLevelAt, zoneAt } from './terrain.ts';

/** Размер картинки земли в пикселях: 1 пиксель на 1 метр. */
export const MAP_SIZE = WORLD_HALF * 2;

type Rgb = [number, number, number];

const mix = (from: Rgb, to: Rgb, t: number): Rgb => [
  lerp(from[0], to[0], t),
  lerp(from[1], to[1], t),
  lerp(from[2], to[2], t),
];

/**
 * Картинка земли сверху. Она служит сразу тремя вещами:
 * текстурой рельефа, мини-картой и большой картой.
 */
function drawGroundMap(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = MAP_SIZE;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(MAP_SIZE, MAP_SIZE);
  const zoneColors = ZONES.map<Rgb>(({ groundColor: c }) => [c >> 16, (c >> 8) & 255, c & 255]);

  // Лес узнаём не для каждого пикселя, а раз в 4 м, и плавно смешиваем: быстрее и без резких границ.
  const step = 4;
  const row = MAP_SIZE / step + 2;
  const zones = new Uint8Array(row * row);
  for (let j = 0; j < row; j++) {
    for (let i = 0; i < row; i++) zones[j * row + i] = zoneAt(i * step - WORLD_HALF, j * step - WORLD_HALF);
  }
  const zoneColor = (px: number, py: number): Rgb => {
    const i = Math.floor(px / step);
    const j = Math.floor(py / step);
    const k = j * row + i;
    const a = zones[k]!;
    const b = zones[k + 1]!;
    const c = zones[k + row]!;
    const d = zones[k + row + 1]!;
    if (a === b && b === c && c === d) return zoneColors[a]!;
    const u = px / step - i;
    const v = py / step - j;
    return mix(mix(zoneColors[a]!, zoneColors[b]!, u), mix(zoneColors[c]!, zoneColors[d]!, u), v);
  };

  for (let py = 0; py < MAP_SIZE; py++) {
    for (let px = 0; px < MAP_SIZE; px++) {
      const x = px + 0.5 - MAP_SIZE / 2;
      const z = py + 0.5 - MAP_SIZE / 2;
      const r = Math.hypot(x, z);
      const base = zoneColor(px, py);
      const shade = 0.92 + noise(x * 0.11, z * 0.11) * 0.1 + noise(x * 0.03 + 7, z * 0.03) * 0.06;
      let color: Rgb = [base[0] * shade, base[1] * shade, base[2] * shade];

      // Тропы и утоптанный двор.
      const path = distanceToPath(x, z) + (noise(x * 0.5, z * 0.5) - 0.5) * 1.6;
      const yardEdge = r + (noise(x * 0.3, z * 0.3) - 0.5) * 7;
      const dirt = Math.max(1 - smoothstep(1.3, 2.7, path), 1 - smoothstep(15, 21, yardEdge));
      if (dirt > 0) {
        const light = 0.95 + noise(x * 0.4, z * 0.4) * 0.08;
        color = mix(color, [216 * light, 189 * light, 152 * light], dirt);
      }
      // Песок и ил у воды, а под водой дно темнеет: на карте видны реки и озёра.
      const h = groundHeight(x, z);
      const level = waterLevelAt(x, z);
      if (h < level + 0.45) {
        const mud = zones[Math.floor(py / step) * row + Math.floor(px / step)] === ZONE.swamp;
        color = mix(color, mud ? [122, 142, 116] : [222, 205, 164], smoothstep(level + 0.45, level + 0.08, h));
        color = mix(color, mud ? [96, 132, 122] : [92, 152, 168], smoothstep(level - 0.05, level - 0.75, h));
      }
      // Чем выше, тем светлее камень.
      if (h > 16) color = mix(color, [186, 184, 180], smoothstep(16, 40, h) * 0.75);
      if (r > PLAY_RADIUS) color = mix(color, [196, 194, 188], smoothstep(PLAY_RADIUS, PLAY_RADIUS + 20, r));

      image.data.set([color[0], color[1], color[2], 255], (py * MAP_SIZE + px) * 4);
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

export const groundMap = drawGroundMap();
