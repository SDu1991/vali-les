import * as THREE from 'three';
import { ModelBuilder } from './ModelBuilder.ts';
import { withSoftLook } from './materials.ts';

/** Удочки: рукоять в нуле, удилище тянется вдоль +y. Под нагрузкой его гнёт шейдер. */

const LOOKS = [
  { length: 2, grip: 0x9b7657, blank: [0xb98f5c, 0xd9b67e], rings: 0x8a8f94, reel: false },
  { length: 2.15, grip: 0x3c4148, blank: [0x2f6f86, 0x8fd0dc], rings: 0xd6dde2, reel: true },
  { length: 2.3, grip: 0x6b2f2a, blank: [0x6a2a5c, 0xffc95a], rings: 0xffdf8a, reel: true },
] as const;

export const rodLength = (level: number): number => LOOKS[Math.max(1, level) - 1]!.length;

export function makeRod(level: number): THREE.BufferGeometry {
  const { length, grip, blank, rings, reel } = LOOKS[Math.max(1, level) - 1]!;
  const b = new ModelBuilder();
  const from = new THREE.Color(blank[0]);
  const to = new THREE.Color(blank[1]);
  const pole = new THREE.CylinderGeometry(0.003, 0.0125, length, 10, 22);
  pole.translate(0, length / 2, 0);
  b.add(pole, null, (_x, y) => (!reel && Math.abs(Math.sin(y * 9)) > 0.985 ? new THREE.Color(0x6b4a2c) : from.clone().lerp(to, y / length)), 0);
  b.cylinder([0.016, 0.02], 0.42, [0, 0.13, 0], grip, undefined, 16).ball(0.024, [0, -0.09, 0], grip);
  for (let i = 1; i <= 6; i++) {
    const t = i / 6;
    b.add(new THREE.TorusGeometry(0.016 * (1.25 - t * 0.75), 0.0022, 6, 14), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0.42 + (length - 0.44) * t, -0.014 * (1.25 - t * 0.75)), rings, 0);
  }
  if (reel) {
    const metal = level === 3 ? 0xffcf66 : 0xaab6be;
    b.cylinder(0.008, 0.07, [0, 0.2, -0.045], 0x59626a, [Math.PI / 2, 0, 0], 10);
    b.cylinder(0.034, 0.045, [0, 0.2, -0.085], metal, undefined, 22).cylinder(0.026, 0.052, [0, 0.2, -0.085], 0xeaf3f5, undefined, 18);
    b.cylinder(0.005, 0.08, [0.045, 0.2, -0.085], 0x59626a, [0, 0, Math.PI / 2], 8).ball(0.013, [0.085, 0.185, -0.085], 0x2e3338);
  }
  return b.build();
}

/** Насколько кончик отгибается, м: вбок и к поплавку. */
export const rodBend = { value: new THREE.Vector2() };
const rodSize = { value: 2 };
export const setRodLength = (length: number): void => void (rodSize.value = length);

export const rodMaterial = withSoftLook(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x5a6064, shininess: 60 }), { rim: 0.8 });
const look = rodMaterial.onBeforeCompile;
rodMaterial.onBeforeCompile = (shader, renderer) => {
  look.call(rodMaterial, shader, renderer);
  shader.uniforms.uBend = rodBend;
  shader.uniforms.uLength = rodSize;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform vec2 uBend;\nuniform float uLength;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat reachUp = max(0.0, position.y - 0.25) / uLength;\ntransformed.xz += uBend * reachUp * reachUp;\ntransformed.y -= dot(uBend, uBend) * 0.3 * reachUp * reachUp;');
};
rodMaterial.customProgramCacheKey = () => 'soft-rod';
