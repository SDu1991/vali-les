import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { BoxGeometry, BufferAttribute, Group, InstancedMesh, Mesh } from 'three';
import {
  barkMaterial, glossyMaterial, glowMaterial, leafMaterial, outdoorMaterial, solidMaterial, stoneMaterial, swayBarkMaterial,
} from '../game/models/materials.ts';

/**
 * Собирает шейдеры заранее. Иначе видеокарта делает это в момент, когда предмет появился впервые,
 * и игра дёргается на первом срубленном дереве или найденном бревне.
 */
export function Warmup() {
  const get = useThree((state) => state.get);
  useEffect(() => {
    const { gl, scene, camera } = get();
    const box = new BoxGeometry();
    const count = box.getAttribute('position').count;
    box.setAttribute('color', new BufferAttribute(new Float32Array(count * 3), 3));
    box.setAttribute('aBark', new BufferAttribute(new Float32Array(count), 1));
    const samples = new Group();
    const materials = [
      solidMaterial, outdoorMaterial, barkMaterial, swayBarkMaterial, stoneMaterial, leafMaterial, glossyMaterial, glowMaterial,
    ];
    for (const material of materials) {
      for (const receiveShadow of [true, false]) {
        const plain = new Mesh(box, material);
        const many = new InstancedMesh(box, material, 1);
        plain.receiveShadow = many.receiveShadow = receiveShadow;
        samples.add(plain, many);
      }
    }
    void gl.compileAsync(samples, camera, scene).catch(() => undefined);
    void gl.compileAsync(scene, camera).catch(() => undefined);
    return () => box.dispose();
  }, [get]);
  return null;
}
