import { ZONE, ZONES } from '../../data/zones.ts';
import { lerp, noise, smoothstep } from '../core/math.ts';
import { WATER_LEVEL, distanceToPath, groundGrain, groundHeight, zoneAt } from './terrain.ts';

/** Размер картинки земли в пикселях: 1 пиксель на 1 метр. */
export const MAP_SIZE = 640;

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

  for (let py = 0; py < MAP_SIZE; py++) {
    for (let px = 0; px < MAP_SIZE; px++) {
      const x = px + 0.5 - MAP_SIZE / 2;
      const z = py + 0.5 - MAP_SIZE / 2;
      const r = Math.hypot(x, z);
      const zone = zoneAt(x, z);
      const base = zoneColors[zone]!;
      const shade = 0.86 + noise(x * 0.11, z * 0.11) * 0.2 + groundGrain(px, py) * 0.09;
      let color: Rgb = [base[0] * shade, base[1] * shade, base[2] * shade];

      // Тропы и утоптанный двор.
      const path = distanceToPath(x, z) + (noise(x * 0.5, z * 0.5) - 0.5) * 1.6;
      const yardEdge = r + (noise(x * 0.3, z * 0.3) - 0.5) * 7;
      const dirt = Math.max(1 - smoothstep(1.3, 2.7, path), 1 - smoothstep(15, 21, yardEdge));
      if (dirt > 0) {
        const light = (0.9 + groundGrain(px, py + 7) * 0.16) * (zone === ZONE.north ? 1.25 : 1);
        const blue = zone === ZONE.north ? 94 : 82;
        color = mix(color, [164 * light, 127 * light, blue * light], dirt);
      }
      // Ил у воды.
      if (zone === ZONE.swamp) {
        const h = groundHeight(x, z);
        if (h < WATER_LEVEL + 0.35) {
          color = mix(color, [52, 62, 44], smoothstep(WATER_LEVEL + 0.35, WATER_LEVEL - 0.1, h));
        }
      }
      // Камень по краю карты.
      if (r > 292) color = mix(color, [125, 122, 116], smoothstep(292, 312, r));

      image.data.set([color[0], color[1], color[2], 255], (py * MAP_SIZE + px) * 4);
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

export const groundMap = drawGroundMap();
