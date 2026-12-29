import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { withSoftLook } from '../game/models/materials.ts';
import { Color, Euler, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { PARTICLE_COUNT, particles } from '../game/systems/particles.ts';

const matrix = new Matrix4();
const position = new Vector3();
const rotation = new Quaternion();
const euler = new Euler();
const scale = new Vector3();

/** Рисует все частицы из systems/particles.ts за один вызов видеокарты. */
export function Particles() {
  const ref = useRef<InstancedMesh>(null!);
  const material = useMemo(() => withSoftLook(new MeshLambertMaterial(), { rim: 0.5 }), []);

  useLayoutEffect(() => {
    const white = new Color(0xffffff);
    for (let i = 0; i < PARTICLE_COUNT; i++) ref.current.setColorAt(i, white);
  }, []);

  useFrame(() => {
    const mesh = ref.current;
    particles.forEach((p, i) => {
      // В последнюю треть жизни частица уменьшается.
      const size = p.life <= 0 ? 0 : Math.min(1, (p.life / p.maxLife) * 3);
      position.set(p.x, p.y, p.z);
      rotation.setFromEuler(euler.set(p.angle, p.angle * 0.7, p.angle * 0.4));
      scale.set(p.sizeX, p.sizeY, p.sizeZ).multiplyScalar(size);
      mesh.setMatrixAt(i, matrix.compose(position, rotation, scale));
      if (p.fresh) {
        p.fresh = false;
        mesh.setColorAt(i, p.color);
        mesh.instanceColor!.needsUpdate = true;
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, PARTICLE_COUNT]} frustumCulled={false}>
      <icosahedronGeometry args={[0.6, 1]} />
      <primitive object={material} attach="material" />
    </instancedMesh>
  );
}
