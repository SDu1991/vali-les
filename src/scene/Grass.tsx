import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Color, ConeGeometry, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { ZONE, ZONES } from '../data/zones.ts';
import { TAU, randomRange } from '../game/core/math.ts';
import { ModelBuilder, UP, transform } from '../game/models/ModelBuilder.ts';
import { solidMaterial } from '../game/models/materials.ts';
import { WATER_LEVEL, distanceToPath, groundHeight, zoneAt } from '../game/world/terrain.ts';

const isPhone = matchMedia('(pointer: coarse)').matches;
const COUNT = isPhone ? 900 : 1700;
/** Трава растёт только в квадрате вокруг игрока и «переезжает» вместе с ним. */
const AREA = 62;

const zoneColors = ZONES.map((zone) => new Color(zone.grassColor));

/** Пучок из пяти изогнутых травинок: у земли темнее, на кончике светлее. */
function makeTuft() {
  const builder = new ModelBuilder();
  const root = new Color(0xc4cdb4);
  const tip = new Color(0xffffff);
  for (let i = 0; i < 5; i++) {
    const height = 0.34 + (i % 3) * 0.07;
    const blade = new ConeGeometry(0.03, height, 5, 5, true);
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

export function Grass() {
  const ref = useRef<InstancedMesh>(null!);
  const planted = useRef({ x: Infinity, z: Infinity });
  const geometry = useMemo(makeTuft, []);
  const tufts = useMemo(
    () =>
      Array.from({ length: COUNT }, () => ({
        x: Math.random() * AREA, z: Math.random() * AREA,
        size: randomRange(0.6, 1.5), angle: Math.random() * TAU,
      })),
    [],
  );

  useFrame(({ camera }) => {
    const { x: cx, z: cz } = camera.position;
    if (Math.hypot(cx - planted.current.x, cz - planted.current.z) < 4) return;
    planted.current = { x: cx, z: cz };

    const matrix = new Matrix4();
    const position = new Vector3();
    const rotation = new Quaternion();
    const scale = new Vector3();
    const color = new Color();
    tufts.forEach((tuft, i) => {
      // Сдвигаем кустик на целое число площадок, чтобы он оказался рядом с игроком.
      const x = tuft.x + AREA * Math.round((cx - tuft.x) / AREA);
      const z = tuft.z + AREA * Math.round((cz - tuft.z) / AREA);
      const y = groundHeight(x, z);
      const zone = zoneAt(x, z);
      const r = Math.hypot(x, z);
      const grows =
        r > 19 && r < 295 && y > WATER_LEVEL && distanceToPath(x, z) > 2.2 &&
        (zone !== ZONE.north || i % 4 === 0);
      position.set(x, y, z);
      rotation.setFromAxisAngle(UP, tuft.angle);
      scale.setScalar(grows ? tuft.size : 0);
      ref.current.setMatrixAt(i, matrix.compose(position, rotation, scale));
      ref.current.setColorAt(i, color.copy(zoneColors[zone]!).multiplyScalar(0.94 + tuft.size * 0.1));
    });
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={ref} args={[geometry, solidMaterial, COUNT]}
      frustumCulled={false} receiveShadow dispose={null}
    />
  );
}
