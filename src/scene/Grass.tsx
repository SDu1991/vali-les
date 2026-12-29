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

function makeTuft() {
  const builder = new ModelBuilder();
  for (let i = 0; i < 4; i++) {
    const a = i * 2;
    const matrix = transform(
      Math.cos(a) * 0.09, 0.22, Math.sin(a) * 0.09, Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4,
    );
    builder.add(new ConeGeometry(0.045, 0.5, 3), matrix, 0xffffff, 0.1);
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
      ref.current.setColorAt(i, color.copy(zoneColors[zone]!).multiplyScalar(0.85 + tuft.size * 0.2));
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
