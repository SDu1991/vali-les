import * as THREE from 'three';
import { TAU, seededRandom } from '../core/math.ts';

/**
 * Картинка с веточками всех видов. Рисуется кодом при загрузке, файлов с текстурами нет.
 * Веточки почти белые: нужный оттенок даёт цвет вершин, поэтому одна картинка годится всем деревьям.
 */

export const LEAF = {
  small: 0, maple: 1, oak: 2, pointed: 3, bough: 4, pine: 5, fern: 6, solid: 7,
} as const;
export type LeafKind = (typeof LEAF)[keyof typeof LEAF];

const TILE = 256;
const COLUMNS = 4;
const ROWS = 2;

/** Участок картинки: u слева и справа, v у основания веточки и на кончике. */
export function leafRect(kind: LeafKind): { left: number; right: number; base: number; tip: number } {
  const column = kind % COLUMNS;
  const row = Math.floor(kind / COLUMNS);
  const inset = 0.004;
  return {
    left: column / COLUMNS + inset, right: (column + 1) / COLUMNS - inset,
    base: (row + 1) / ROWS - inset, tip: row / ROWS + inset,
  };
}

/** Точка внутри сплошного участка: для деталей без текстуры. */
export const SOLID_UV: [number, number] = [0.875, 0.75];

type Pen = CanvasRenderingContext2D;
type LeafPath = (pen: Pen, length: number) => void;

const oval: LeafPath = (pen, l) => {
  pen.moveTo(0, 0);
  pen.bezierCurveTo(l * 0.42, -l * 0.2, l * 0.36, -l * 0.75, 0, -l);
  pen.bezierCurveTo(-l * 0.36, -l * 0.75, -l * 0.42, -l * 0.2, 0, 0);
};

const lance: LeafPath = (pen, l) => {
  pen.moveTo(0, 0);
  pen.bezierCurveTo(l * 0.3, -l * 0.25, l * 0.24, -l * 0.7, 0, -l * 1.1);
  pen.bezierCurveTo(-l * 0.24, -l * 0.7, -l * 0.3, -l * 0.25, 0, 0);
};

/** Кленовый лист: пять острых лопастей. */
const maple: LeafPath = (pen, l) => {
  const tips: [number, number][] = [[2.25, 0.6], [1.15, 0.92], [0, 1.08], [-1.15, 0.92], [-2.25, 0.6]];
  pen.moveTo(0, 0);
  tips.forEach(([angle, size], i) => {
    const at = (a: number, r: number): [number, number] => [Math.sin(a) * r * l, -l * 0.35 - Math.cos(a) * r * l * 0.72];
    pen.quadraticCurveTo(...at(angle + 0.3, size * 0.55), ...at(angle + 0.1, size * 0.8));
    pen.lineTo(...at(angle, size));
    pen.lineTo(...at(angle - 0.1, size * 0.8));
    const next = tips[i + 1];
    if (next) pen.quadraticCurveTo(...at(angle - 0.3, size * 0.55), ...at((angle + next[0]) / 2, 0.42));
  });
  pen.closePath();
};

/** Дубовый лист: волнистый край с округлыми выступами. */
const oak: LeafPath = (pen, l) => {
  const steps = 48;
  for (let side = 1; side >= -1; side -= 2) {
    for (let i = 0; i <= steps; i++) {
      const t = side > 0 ? i / steps : 1 - i / steps;
      const width = Math.sin(Math.PI * Math.pow(t, 0.8)) * 0.36 * (0.72 + 0.34 * Math.sin(t * TAU * 3.6 - 1.2));
      const x = side * Math.max(0, width) * l;
      if (i === 0 && side > 0) pen.moveTo(x, -t * l * 1.1);
      else pen.lineTo(x, -t * l * 1.1);
    }
  }
  pen.closePath();
};

function drawLeaf(pen: Pen, path: LeafPath, x: number, y: number, angle: number, length: number, shade: number): void {
  pen.save();
  pen.translate(x, y);
  pen.rotate(angle);
  const gradient = pen.createLinearGradient(-length * 0.3, 0, length * 0.35, -length);
  const tone = (k: number): string => {
    const v = Math.round(Math.min(255, 255 * shade * k));
    return `rgb(${v}, ${v}, ${Math.round(v * 0.95)})`;
  };
  gradient.addColorStop(0, tone(0.74));
  gradient.addColorStop(0.55, tone(0.95));
  gradient.addColorStop(1, tone(1.08));
  pen.fillStyle = gradient;
  pen.beginPath();
  path(pen, length);
  pen.fill();
  // Прожилки.
  pen.strokeStyle = tone(1.2);
  pen.lineWidth = Math.max(1, length * 0.03);
  pen.beginPath();
  pen.moveTo(0, 0);
  pen.lineTo(0, -length * 0.92);
  for (let i = 1; i < 5; i++) {
    const v = -length * (0.12 + i * 0.16);
    pen.moveTo(0, v);
    pen.lineTo(length * 0.2, v - length * 0.13);
    pen.moveTo(0, v);
    pen.lineTo(-length * 0.2, v - length * 0.13);
  }
  pen.globalAlpha = 0.5;
  pen.stroke();
  pen.restore();
}

/** Веточка с листьями: стебель идёт снизу вверх, листья по сторонам. */
function drawSprig(pen: Pen, path: LeafPath, count: number, size: number, seed: number): void {
  const random = seededRandom(seed);
  pen.strokeStyle = 'rgb(150, 132, 112)';
  pen.lineCap = 'round';
  pen.lineWidth = 5;
  pen.beginPath();
  pen.moveTo(128, 252);
  pen.quadraticCurveTo(120, 150, 132, 46);
  pen.stroke();
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const side = i % 2 ? 1 : -1;
    const y = 214 - t * 156;
    const reach = 20 + (1 - Math.abs(t - 0.4)) * 34;
    const x = 128 + side * reach * (0.25 + random() * 0.5);
    pen.lineWidth = 2.5;
    pen.beginPath();
    pen.moveTo(127, y + 14);
    pen.lineTo(x, y);
    pen.stroke();
    drawLeaf(pen, path, x, y, side * (0.75 + random() * 0.65) * (1 - t * 0.55), size * (0.8 + random() * 0.4), 0.74 + random() * 0.24);
  }
  drawLeaf(pen, path, 130, 62, (random() - 0.5) * 0.4, size, 0.98);
}

function drawNeedles(pen: Pen, x0: number, y0: number, x1: number, y1: number, length: number, seed: number): void {
  const random = seededRandom(seed);
  pen.strokeStyle = 'rgb(156, 134, 112)';
  pen.lineWidth = 4;
  pen.lineCap = 'round';
  pen.beginPath();
  pen.moveTo(x0, y0);
  pen.lineTo(x1, y1);
  pen.stroke();
  const along = Math.atan2(y1 - y0, x1 - x0);
  const steps = Math.round(Math.hypot(x1 - x0, y1 - y0) / 2.4);
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    for (const side of [-1, 1]) {
      const angle = along + side * (0.62 + random() * 0.38);
      const l = length * (0.7 + random() * 0.45) * (1 - t * 0.35);
      const v = Math.round(150 + random() * 105);
      pen.strokeStyle = `rgb(${v}, ${v}, ${Math.round(v * 0.96)})`;
      pen.lineWidth = 2.6;
      pen.beginPath();
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      pen.moveTo(x, y);
      pen.lineTo(x + Math.cos(angle) * l, y + Math.sin(angle) * l);
      pen.stroke();
    }
  }
}

function drawTile(pen: Pen, kind: number): void {
  switch (kind) {
    case LEAF.small: return drawSprig(pen, oval, 15, 44, 3);
    case LEAF.maple: return drawSprig(pen, maple, 8, 60, 5);
    case LEAF.oak: return drawSprig(pen, oak, 9, 66, 8);
    case LEAF.pointed: return drawSprig(pen, lance, 14, 50, 11);
    case LEAF.bough: {
      // Еловая лапа: главный стебель и боковые веточки, все в хвое.
      drawNeedles(pen, 128, 254, 128, 22, 20, 21);
      for (let i = 0; i < 9; i++) {
        const y = 226 - i * 22;
        const l = 96 * (1 - i / 11);
        for (const side of [-1, 1]) drawNeedles(pen, 128, y, 128 + side * l, y - l * 0.52, 15, 40 + i * 2 + side);
      }
      return;
    }
    case LEAF.pine:
      for (let i = 0; i < 13; i++) {
        const a = -Math.PI / 2 + (i - 6) * 0.23;
        drawNeedles(pen, 128, 236, 128 + Math.cos(a) * 112, 236 + Math.sin(a) * 190, 24, 80 + i);
      }
      return;
    case LEAF.fern:
      pen.strokeStyle = 'rgb(180, 180, 150)';
      pen.lineWidth = 5;
      pen.beginPath();
      pen.moveTo(128, 254);
      pen.lineTo(128, 12);
      pen.stroke();
      for (let i = 0; i < 24; i++) {
        const t = i / 23;
        const l = 92 * Math.sin(Math.PI * Math.min(1, 0.22 + (1 - t) * 0.72)) * (1 - t * 0.55);
        for (const side of [-1, 1]) drawLeaf(pen, lance, 128, 236 - t * 216, side * 1.28, l, 0.78 + 0.2 * t);
      }
      return;
    default:
      pen.fillStyle = '#fff';
      pen.fillRect(0, 0, TILE, TILE);
  }
}

function createLeafTexture(): THREE.DataTexture {
  const canvas = document.createElement('canvas');
  canvas.width = TILE * COLUMNS;
  canvas.height = TILE * ROWS;
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  for (let kind = 0; kind < COLUMNS * ROWS; kind++) {
    pen.save();
    pen.beginPath();
    pen.rect((kind % COLUMNS) * TILE, Math.floor(kind / COLUMNS) * TILE, TILE, TILE);
    pen.clip();
    pen.translate((kind % COLUMNS) * TILE, Math.floor(kind / COLUMNS) * TILE);
    drawTile(pen, kind);
    pen.restore();
  }
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  // Прозрачные точки красим светлым: иначе вдали вокруг листьев появится чёрная кайма.
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3]! / 255;
    for (let c = 0; c < 3; c++) data[i + c] = data[i + c]! * alpha + 205 * (1 - alpha);
  }
  const texture = new THREE.DataTexture(new Uint8Array(data.buffer), canvas.width, canvas.height);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export const leafTexture = createLeafTexture();
