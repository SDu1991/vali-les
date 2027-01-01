import { Euler, Quaternion, Vector3 } from 'three';
import { clamp } from '../game/core/math.ts';

/** Позы инструмента в руках. Камера в нуле и смотрит вдоль −z, единицы это метры. */

export interface Pose {
  position: Vector3;
  turn: Quaternion;
  /** Где на рукояти правая рука, м от её конца. На замахе она скользит вниз. */
  slide: number;
}

const pose = (x: number, y: number, z: number, rx: number, ry: number, rz: number, slide = 0.4): Pose => ({
  position: new Vector3(x, y, z), turn: new Quaternion().setFromEuler(new Euler(rx, ry, rz)), slide,
});

export const newPose = (): Pose => pose(0, 0, 0, 0, 0, 0);

export const copyPose = (to: Pose, from: Pose): void => {
  to.position.copy(from.position);
  to.turn.copy(from.turn);
  to.slide = from.slide;
};

/** Плавно смешивает две позы. */
export function mix(to: Pose, a: Pose, b: Pose, t: number): void {
  to.position.lerpVectors(a.position, b.position, t);
  to.turn.slerpQuaternions(a.turn, b.turn, t);
  to.slide = a.slide + (b.slide - a.slide) * t;
}

export const AXE_IDLE = pose(0.3, -0.6, -0.72, -0.3, -0.16, 0.02, 0.36);
export const AXE_RUN = pose(0.27, -0.56, -0.7, -0.38, -0.45, 0.62, 0.34);
/** Топор лежит перед лицом лезвием вверх: точим. */
export const AXE_SHARPEN = pose(0.36, -0.27, -0.66, -0.45, -0.3, 1.2, 0.1);

/** Одиночный удар: замах, касание, конец движения. */
interface Swing {
  wind: Pose;
  hit: Pose;
  /** Куда уходит топор, если промахнулся. */
  through: Pose;
}

export const SWINGS: Swing[] = [
  // Наискосок справа налево, основной.
  {
    wind: pose(0.4, -0.5, -0.74, 0.12, -0.75, -0.42, 0.44),
    hit: pose(0.4, -0.46, -0.84, -0.7, 0.3, 0.72, 0.16),
    through: pose(-0.14, -0.6, -0.72, -1.25, 0.75, 1.5, 0.14),
  },
  // Сверху вниз.
  {
    wind: pose(0.24, -0.34, -0.76, 0.3, -1.1, -0.16, 0.46),
    hit: pose(0.12, -0.46, -0.76, -0.86, -1.1, 0.12, 0.16),
    through: pose(0.04, -0.72, -0.66, -1.5, -1.05, 0.2, 0.14),
  },
  // Почти горизонтально, с разворотом корпуса.
  {
    wind: pose(0.36, -0.4, -0.74, -0.05, -0.85, -0.72, 0.42),
    hit: pose(0.48, -0.36, -0.84, -0.8, 0.3, 0.98, 0.18),
    through: pose(-0.24, -0.42, -0.7, -1.2, 0.7, 1.75, 0.16),
  },
];

const easeOut = (t: number): number => 1 - (1 - t) ** 3;
const easeIn = (t: number): number => t * t * t;
const easeBoth = (t: number): number => t * t * (3 - 2 * t);
const part = (t: number, a: number, b: number): number => clamp((t - a) / (b - a), 0, 1);

/**
 * Удар топором, t от 0 до 1. Медленно отводим и на миг замираем, резко бьём.
 * Лезвие застревает в дереве, потом его выдёргивают. При промахе топор пролетает дальше.
 */
export function swingPose(to: Pose, rest: Pose, variant: number, t: number, landed: boolean): void {
  const { wind, hit, through } = SWINGS[variant]!;
  if (t < 0.36) mix(to, rest, wind, easeOut(part(t, 0, 0.34)));
  else if (t < 0.52) mix(to, wind, hit, easeIn(part(t, 0.36, 0.52)));
  else if (landed) {
    if (t < 0.64) {
      // Застрял: рукоять мелко дрожит.
      copyPose(to, hit);
      const ring = Math.exp(-(t - 0.52) * 26) * Math.sin((t - 0.52) * 170);
      to.position.y += ring * 0.012;
      to.turn.multiply(shiver.setFromAxisAngle(FORWARD, ring * 0.05));
    } else {
      mix(to, hit, rest, easeBoth(part(t, 0.64, 1)));
      // Выдёргиваем на себя.
      to.position.z += Math.sin(part(t, 0.64, 0.86) * Math.PI) * 0.1;
    }
  } else if (t < 0.66) mix(to, hit, through, easeOut(part(t, 0.52, 0.66)));
  else mix(to, through, rest, easeBoth(part(t, 0.66, 1)));
}
const shiver = new Quaternion();
const FORWARD = new Vector3(0, 0, 1);

export const SAW_IDLE = pose(0.25, -0.36, -0.56, 0.1, 0.16, 0);
export const SAW_CUT = pose(0.14, -0.3, -0.7, 0.04, 0.26, -0.5);
export const SAW_RUN = pose(0.22, -0.42, -0.5, 0.34, 0.45, -0.12);
export const SAW_POUR = pose(0.2, -0.4, -0.52, 0.1, 0.4, 0.7);

export const RIFLE_IDLE = pose(0.16, -0.19, -0.42, 0.04, 0.11, 0);
/** Мушка чуть ниже центра, чтобы не закрывать цель. */
export const RIFLE_AIM = pose(0, -0.092, -0.4, 0.012, 0, 0);
export const RIFLE_RUN = pose(0.2, -0.27, -0.46, 0.4, 0.68, 0.18);
export const RIFLE_RELOAD = pose(0.1, -0.22, -0.42, -0.42, 0.35, 0.25);

/** Удочка: покой, замах назад, заброс, вываживание. */
export const ROD_IDLE = pose(0.2, -0.36, -0.5, -0.86, 0.1, 0.06);
export const ROD_RUN = pose(0.24, -0.4, -0.48, -0.45, -0.3, 0.35);
export const ROD_BACK = pose(0.24, -0.26, -0.42, 0.62, 0.1, -0.12);
export const ROD_THROW = pose(0.16, -0.34, -0.62, -1.42, 0.06, 0.04);
export const ROD_FIGHT = pose(0.15, -0.38, -0.5, -0.86, 0.06, 0);

/** Пружина: значение догоняет цель, проскакивает и успокаивается. Так движется всё, у чего есть вес. */
export class Spring {
  value = 0;
  speed = 0;
  private readonly stiffness: number;
  private readonly damping: number;

  constructor(stiffness = 120, damping = 14) {
    this.stiffness = stiffness;
    this.damping = damping;
  }

  update(goal: number, dt: number): number {
    // Маленькие шаги, чтобы пружина не «взорвалась» при низкой частоте кадров.
    const steps = Math.ceil(dt / 0.012);
    const step = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.speed += ((goal - this.value) * this.stiffness - this.speed * this.damping) * step;
      this.value += this.speed * step;
    }
    return this.value;
  }
}

/**
 * Сгибает руку в локте: зная плечо, кисть и длины костей, находит, где локоть.
 * Если до кисти не дотянуться, подаётся вперёд плечо.
 */
export function bendArm(shoulder: Vector3, wrist: Vector3, elbowSide: Vector3, upper: number, fore: number, elbow: Vector3): void {
  toWrist.copy(wrist).sub(shoulder);
  let distance = toWrist.length();
  const reach = (upper + fore) * 0.985;
  if (distance > reach) {
    shoulder.addScaledVector(toWrist, 1 - reach / distance);
    toWrist.copy(wrist).sub(shoulder);
    distance = reach;
  }
  toWrist.divideScalar(distance || 1);
  const along = (upper * upper - fore * fore + distance * distance) / (2 * distance);
  const aside = Math.sqrt(Math.max(0, upper * upper - along * along));
  // Направление локтя, перпендикулярное линии плечо–кисть.
  bend.copy(elbowSide).addScaledVector(toWrist, -elbowSide.dot(toWrist)).normalize();
  elbow.copy(shoulder).addScaledVector(toWrist, along).addScaledVector(bend, aside);
}
const toWrist = new Vector3();
const bend = new Vector3();
