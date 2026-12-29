import * as THREE from 'three';
import { worm, type WormId } from '../../data/worms.ts';
import { ModelBuilder } from './ModelBuilder.ts';

/**
 * Червяк вдоль оси x, голова на +x. curl сворачивает его колечком: так он лежит в рюкзаке.
 * В пещере он прямой, а извивается уже в шейдере.
 */
export function makeWorm(id: WormId, curl = 0): THREE.BufferGeometry {
  const { length, girth, colors: [main, second] } = worm(id);
  const b = new ModelBuilder();
  const a = new THREE.Color(main);
  const c = new THREE.Color(second);
  const at = (t: number): THREE.Vector3 => {
    if (!curl) return new THREE.Vector3((t - 0.5) * length, girth * 0.9, 0);
    const angle = t * Math.PI * 2 * curl;
    const r = (length / (Math.PI * 2 * curl)) * (0.75 + t * 0.5);
    return new THREE.Vector3(Math.cos(angle) * r, girth * (0.9 + t * 0.8), Math.sin(angle) * r);
  };
  const segments = 26;
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => at(i / 11)));
  const tube = new THREE.TubeGeometry(curve, segments, girth, 9, false);
  const p = tube.getAttribute('position');
  const rings = new Float32Array(p.count);
  const center = new THREE.Vector3();
  const point = new THREE.Vector3();
  // Сужаем концы и делаем кольца-перетяжки.
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, center);
    const taper = Math.sin(Math.min(1, Math.min(t * 5, (1 - t) * 7 + 0.35)) * Math.PI * 0.5);
    const ring = 1 - 0.12 * (0.5 + 0.5 * Math.cos(t * Math.PI * 2 * 11));
    for (let k = 0; k <= 9; k++) {
      const n = i * 10 + k;
      point.fromBufferAttribute(p, n).sub(center).multiplyScalar(taper * ring).add(center);
      p.setXYZ(n, point.x, point.y, point.z);
      rings[n] = ring;
    }
  }
  tube.computeVertexNormals();
  // Цвет берём по месту на теле: кольца темнее, спинка светлее.
  b.add(tube, null, (x, y, z) => {
    const t = curl ? Math.atan2(z, x) * 7 : (x / length) * Math.PI * 22;
    return a.clone().lerp(c, 0.5 + 0.5 * Math.cos(t) * 0.7 + (y < girth * 0.7 ? 0.2 : 0));
  }, 0);
  const head = at(1);
  b.ball(girth * 0.95, [head.x, head.y, head.z], a);
  if (id === 'blindCentipede') {
    for (let i = 1; i < 14; i++) {
      const spot = at(i / 14);
      for (const side of [-1, 1]) {
        b.cylinder([0.004, 0.007], girth * 1.9, [spot.x, spot.y - girth * 0.35, spot.z + side * girth * 1.15], c, [side * 1.05, 0, 0], 6);
      }
    }
  } else if (id !== 'stinkSlug') {
    for (const side of [-1, 1]) b.ball(girth * 0.2, [head.x + girth * 0.65, head.y + girth * 0.4, head.z + side * girth * 0.4], 0x2a2422);
  } else {
    for (const side of [-1, 1]) b.cylinder(girth * 0.1, girth * 1.3, [head.x, head.y + girth, head.z + side * girth * 0.4], c, [side * 0.4, 0, -0.5], 8).ball(girth * 0.18, [head.x + girth * 0.32, head.y + girth * 1.6, head.z + side * girth * 0.65], 0x2a2422);
  }
  return b.build();
}
