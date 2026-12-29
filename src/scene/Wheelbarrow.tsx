import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Group, Mesh } from 'three';
import { makeCartLoad } from '../game/models/logModels.ts';
import { solidMaterial } from '../game/models/materials.ts';
import { CART_WHEEL, makeCartBody, makeCartWheel } from '../game/models/vehicleModels.ts';
import { cart, cartMatrix } from '../game/systems/wheelbarrow.ts';
import { useGameStore } from '../store/gameStore.ts';

export function Wheelbarrow() {
  const owned = useGameStore((s) => Boolean(s.save.gear.wheelbarrow));
  return owned ? <CartModel /> : null;
}

function CartModel() {
  const root = useRef<Group>(null!);
  const wheel = useRef<Mesh>(null!);
  const cargo = useGameStore((s) => s.save.barrow);
  const body = useMemo(makeCartBody, []);
  const wheelGeometry = useMemo(makeCartWheel, []);
  const load = useMemo(() => makeCartLoad(cargo), [cargo]);
  useEffect(() => () => load?.dispose(), [load]);

  useFrame(() => {
    cartMatrix(root.current.matrix);
    root.current.matrixWorldNeedsUpdate = true;
    wheel.current.rotation.x = cart.wheelAngle;
  });

  return (
    <group ref={root} matrixAutoUpdate={false} dispose={null}>
      <mesh geometry={body} material={solidMaterial} castShadow receiveShadow />
      <mesh ref={wheel} geometry={wheelGeometry} material={solidMaterial} position={[0, CART_WHEEL.y, CART_WHEEL.z]} castShadow />
      {load && <mesh geometry={load} material={solidMaterial} castShadow receiveShadow dispose={null} />}
    </group>
  );
}
