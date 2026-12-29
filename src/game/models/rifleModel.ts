import * as THREE from 'three';
import { ModelBuilder, smoothShape, transform } from './ModelBuilder.ts';

const HALF_PI = Math.PI / 2;
const WOOD = 0x9c6a42;
const STEEL = 0x66727c;

/** Двустволка. Смотрит вдоль −z, правая ладонь лежит на шейке приклада около нуля. */
export function makeRifle(): THREE.BufferGeometry {
  const b = new ModelBuilder();
  // Приклад: вытянутый профиль с изгибом.
  const outline = new THREE.Shape();
  outline.moveTo(-0.04, 0.03);
  outline.quadraticCurveTo(0.1, 0.028, 0.2, 0.012);
  outline.lineTo(0.43, -0.002);
  outline.lineTo(0.435, -0.125);
  outline.quadraticCurveTo(0.26, -0.085, 0.14, -0.034);
  outline.quadraticCurveTo(0.05, -0.03, -0.04, -0.018);
  const stock = new THREE.ExtrudeGeometry(outline, { depth: 0.022, curveSegments: 14, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.009, bevelSegments: 4 });
  stock.translate(0, 0, -0.011);
  const wood = new THREE.Color(WOOD);
  const grain = new THREE.Color(0x7a4f30);
  b.add(smoothShape(stock), transform(0, 0, 0, 0, -HALF_PI, 0), (_x, y, z) => wood.clone().lerp(grain, 0.5 + 0.5 * Math.sin(z * 34 + y * 90)), 0);
  b.box([0.05, 0.13, 0.022], [0, -0.063, 0.435], 0x4c4442, [0.02, 0, 0]);
  // Колодка, спуск и скоба.
  b.box([0.046, 0.062, 0.13], [0, 0.012, -0.09], 0x9aa7b0, undefined, 0.02);
  b.box([0.04, 0.012, 0.05], [0, 0.044, -0.05], STEEL).cylinder(0.005, 0.022, [0, 0.052, -0.03], 0xd8b264, [0.7, 0, 0], 10);
  b.add(new THREE.TorusGeometry(0.03, 0.0045, 8, 24), transform(0, -0.032, -0.06, 0, HALF_PI, 0), STEEL);
  b.box([0.007, 0.03, 0.007], [0, -0.024, -0.062], 0xd8b264, [0.3, 0, 0]);
  // Стволы, планка и цевьё.
  for (const x of [-0.0145, 0.0145]) {
    b.cylinder(0.0145, 0.64, [x, 0.034, -0.47], STEEL, [HALF_PI, 0, 0], 20);
    b.cylinder(0.0105, 0.004, [x, 0.034, -0.791], 0x23282c, [HALF_PI, 0, 0], 16);
  }
  b.box([0.009, 0.007, 0.62], [0, 0.049, -0.47], 0x7f8b94).ball(0.0055, [0, 0.057, -0.775], 0xffd98a);
  b.box([0.052, 0.036, 0.25], [0, 0.006, -0.28], (_x, y, z) => wood.clone().lerp(grain, 0.5 + 0.5 * Math.sin(z * 40 + y * 70)));
  for (let i = 0; i < 6; i++) b.box([0.054, 0.012, 0.006], [0, 0.004, -0.2 - i * 0.03], 0x7a4f30);
  return b.build();
}

/** Вспышка у стволов: звезда из вытянутых лепестков. */
export function makeFlash(): THREE.BufferGeometry {
  const b = new ModelBuilder();
  for (let i = 0; i < 5; i++) b.ball(0.05, [0, 0, 0], i % 2 ? 0xffe9a8 : 0xffb347, [0.35, 2.1, 0.35], [0, 0, (i / 5) * Math.PI]);
  b.ball(0.06, [0, 0, -0.05], 0xfff6da, [0.9, 0.9, 2.2]);
  return b.build();
}
