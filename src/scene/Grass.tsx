import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Color, ConeGeometry, Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import { isNearPlace } from '../data/places.ts';
import { ZONE, ZONES } from '../data/zones.ts';
import { TAU, randomRange } from '../game/core/math.ts';
import { wasteAt, wasteland } from '../game/world/plots.ts';
import { isCut } from '../game/world/caves.ts';
import { ModelBuilder, UP, transform } from '../game/models/ModelBuilder.ts';
import { outdoorMaterial } from '../game/models/materials.ts';
import { PLAY_RADIUS, distanceToPath, groundHeight, slopeAt, waterLevelAt, zoneAt } from '../game/world/terrain.ts';
import { InstanceList } from './instances.ts';
import { isInView, view } from './view.ts';

const isPhone = matchMedia('(pointer: coarse)').matches;
const COUNT = isPhone ? 900 : 1700;
/** Трава растёт только в квадрате вокруг игрока и «переезжает» вместе с ним. */
const AREA = 62;

const zoneColors = ZONES.map((zone) => new Color(zone.grassColor));

/** Пучок из пяти изогнутых травинок: у земли темнее, на кончике светлее. */
function makeTuft(): BufferGeometry {
  const builder = new ModelBuilder();
  const root = new Color(0xc4cdb4);
  const tip = new Color(0xffffff);
  for (let i = 0; i < 5; i++) {
    const height = 0.34 + (i % 3) * 0.07;
    // Травинка толщиной в пару пикселей: трёх граней и трёх изгибов ей достаточно.
    const blade = new ConeGeometry(0.031, height, 3, 3, true);
    const p = blade.getAttribute('position');
    const n = blade.getAttribute('normal');
    for (let k = 0; k < p.count; k++) {
      const t = p.getY(k) / height + 0.5;
      p.setXYZ(k, p.getX(k) + t * t * 0.13, p.getY(k) + height / 2, p.getZ(k) * 0.45);
      // Свет как у земли под травинкой: тогда трава сливается с поляной, а не рябит.
      n.setXYZ(k, 0, 1, 0);
    }
    const a = i * 1.257;
    const matrix = transform(Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07, 0, -a, 0);
    builder.add(blade, matrix, (_x, y) => root.clone().lerp(tip, Math.min(1, y / 0.4)), 0.02);
  }
  return builder.build();
}

interface Tuft {
  x: number;
  z: number;
  size: number;
  angle: number;
  /** Растёт ли здесь трава: не на тропе, не в воде, не во дворе. */
  grows: boolean;
  y: number;
}

const matrix = new Matrix4();
const position = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3();
const color = new Color();
/** Сухая трава вырубки. */
const dry = new Color(0xb39a6a);

export function Grass() {
  const list = useMemo(() => {
    const result = new InstanceList([[makeTuft(), outdoorMaterial]], COUNT, true);
    result.meshes[0]!.receiveShadow = true;
    result.meshes[0]!.renderOrder = 3;
    return result;
  }, []);
  const tufts = useMemo(
    (): Tuft[] =>
      Array.from({ length: COUNT }, () => ({
        x: Math.random() * AREA, z: Math.random() * AREA, y: 0, grows: false,
        size: randomRange(0.6, 1.5), angle: Math.random() * TAU,
      })),
    [],
  );
  const matrices = useMemo(() => new Float32Array(COUNT * 16), []);
  const colors = useMemo(() => new Float32Array(COUNT * 3), []);
  const last = useRef({ stamp: -1, x: Infinity, z: Infinity, waste: 0 });

  /** Переносит пучок на целое число площадок, чтобы он оказался рядом с игроком. */
  const settle = (tuft: Tuft, i: number): void => {
    const x = tuft.x + AREA * Math.round((view.x - tuft.x) / AREA);
    const z = tuft.z + AREA * Math.round((view.z - tuft.z) / AREA);
    if (x === tuft.x && z === tuft.z && last.current.x !== Infinity && last.current.waste === wasteland.version) return;
    tuft.x = x;
    tuft.z = z;
    tuft.y = groundHeight(x, z);
    const zone = zoneAt(x, z);
    const r = Math.hypot(x, z);
    const waste = wasteAt(x, z);
    tuft.grows =
      r > 19 && r < PLAY_RADIUS && tuft.y > waterLevelAt(x, z) && slopeAt(x, z) < 0.75 && tuft.y < 40 && distanceToPath(x, z) > 2.2 && !isNearPlace(x, z, -2.6) && !isCut(x, z, 0.4) &&
      (zone !== ZONE.north || i % 4 === 0) && (zone !== ZONE.rocks || i % 3 === 0) &&
      // На пустоши остаётся один пучок из десяти.
      waste < 0.15 + (i % 10) * 0.085;
    position.set(x, tuft.y, z);
    rotation.setFromAxisAngle(UP, tuft.angle);
    matrix.compose(position, rotation, scale.setScalar(tuft.size)).toArray(matrices, i * 16);
    color.copy(zoneColors[zone]!).multiplyScalar(0.94 + tuft.size * 0.1).lerp(dry, waste * 0.8).toArray(colors, i * 3);
  };

  useFrame(() => {
    const changed = last.current.waste !== wasteland.version;
    if (last.current.stamp === view.stamp && !changed) return;
    if (changed || Math.hypot(view.x - last.current.x, view.z - last.current.z) > 4) {
      tufts.forEach(settle);
      last.current.waste = wasteland.version;
      last.current.x = view.x;
      last.current.z = view.z;
    }
    last.current.stamp = view.stamp;
    list.clear();
    tufts.forEach((tuft, i) => {
      if (tuft.grows && isInView(tuft.x, tuft.y, tuft.z, 0.8)) list.push(matrices, i, colors);
    });
    list.flush();
  });

  return <primitive object={list.meshes[0]!} dispose={null} />;
}
