import * as THREE from 'three';
import { ANIMATION_PRESETS, AnimationParams, AnimationPresetId } from '../types';
import { RestTransformMap } from './animations';

const AMPHIBIAN_BONE_NAMES = [
  'Root',
  'Spine',
  'Head',
  'Tail',
  'ArmL_Shoulder',
  'ArmL_Elbow',
  'ArmL_Hand',
  'ArmR_Shoulder',
  'ArmR_Elbow',
  'ArmR_Hand',
  'LegL_Hip',
  'LegL_Knee',
  'LegL_Foot',
  'LegR_Hip',
  'LegR_Knee',
  'LegR_Foot',
] as const;

type AmphBoneName = (typeof AMPHIBIAN_BONE_NAMES)[number];

interface AmphPoseSample {
  posOffset?: Partial<Record<AmphBoneName, [number, number, number]>>;
  rotOffset?: Partial<Record<AmphBoneName, [number, number, number]>>;
}

const _euler = new THREE.Euler();
const _deltaQuat = new THREE.Quaternion();
const _finalQuat = new THREE.Quaternion();

function pulse(u: number, center: number, width: number): number {
  const d = Math.abs(u - center) / width;
  if (d >= 1) return 0;
  return 0.5 * (1 + Math.cos(d * Math.PI));
}

function sampleAmphibianPose(
  preset: AnimationPresetId,
  u: number,
  amp: number,
): AmphPoseSample {
  const tau = Math.PI * 2;
  const p = u * tau;

  if (preset === 'anf_parado') {
    const breath = Math.sin(p);
    return {
      posOffset: { Root: [0, breath * 0.016, 0] },
      rotOffset: {
        Spine: [-0.02 + breath * 0.025, 0, 0],
        Head: [breath * 0.045, Math.sin(p * 0.5) * 0.08, Math.sin(p) * 0.02],
        Tail: [0, Math.sin(p) * 0.08, 0],
        ArmL_Shoulder: [breath * 0.02, 0, 0],
        ArmR_Shoulder: [breath * 0.02, 0, 0],
      },
    };
  }

  if (preset === 'anf_pular') {
    // Crouch -> explosive jump arc with extended hind legs -> foreleg brace -> settle
    const crouch = pulse(u, 0.14, 0.14);
    const airborne = pulse(u, 0.48, 0.34);
    const jumpArc = airborne * 1.15 * amp;
    const landSquash = pulse(u, 0.84, 0.14);

    const legKick = pulse(u, 0.44, 0.24) * 1.15 * amp;
    const armReach = pulse(u, 0.58, 0.26) * 0.45 * amp;

    return {
      posOffset: { Root: [0, jumpArc - crouch * 0.1 - landSquash * 0.08, 0] },
      rotOffset: {
        Spine: [-airborne * 0.22 + crouch * 0.24 + landSquash * 0.18, 0, 0],
        Head: [airborne * 0.12 - crouch * 0.15, 0, 0],
        Tail: [airborne * 0.2, Math.sin(p) * 0.06, 0],
        LegL_Hip: [legKick * 0.85, -legKick * 0.22, -legKick * 0.18],
        LegL_Knee: [-legKick * 0.95, 0, 0],
        LegL_Foot: [legKick * 0.45, 0, 0],
        LegR_Hip: [legKick * 0.85, legKick * 0.22, legKick * 0.18],
        LegR_Knee: [-legKick * 0.95, 0, 0],
        LegR_Foot: [legKick * 0.45, 0, 0],
        ArmL_Shoulder: [-armReach, 0, crouch * 0.12],
        ArmL_Elbow: [armReach * 0.45, 0, 0],
        ArmR_Shoulder: [-armReach, 0, -crouch * 0.12],
        ArmR_Elbow: [armReach * 0.45, 0, 0],
      },
    };
  }

  if (preset === 'anf_andar') {
    // Diagonal tetrapod crawl (works great for frogs, toads, and salamanders!)
    const swing = Math.sin(p);
    const liftA = Math.max(0, Math.cos(p));
    const liftB = Math.max(0, -Math.cos(p));
    const step = 0.34 * amp;

    return {
      posOffset: { Root: [0, Math.abs(Math.sin(p)) * 0.035, 0] },
      rotOffset: {
        Spine: [0, swing * 0.1 * amp, swing * 0.04],
        Head: [0, -swing * 0.08 * amp, 0],
        Tail: [0, -swing * 0.22 * amp, 0],
        ArmL_Shoulder: [swing * step, swing * 0.18, liftA * 0.2 * amp],
        ArmL_Elbow: [-liftA * 0.25 * amp, 0, 0],
        LegR_Hip: [swing * step, -swing * 0.16, -liftA * 0.18 * amp],
        LegR_Knee: [-liftA * 0.28 * amp, 0, 0],
        ArmR_Shoulder: [-swing * step, swing * 0.18, -liftB * 0.2 * amp],
        ArmR_Elbow: [-liftB * 0.25 * amp, 0, 0],
        LegL_Hip: [-swing * step, -swing * 0.16, liftB * 0.18 * amp],
        LegL_Knee: [-liftB * 0.28 * amp, 0, 0],
      },
    };
  }

  if (preset === 'anf_nadar') {
    // Rhythmic frog breaststroke swim kick
    const kick = Math.max(0, Math.sin(p));
    const recover = Math.max(0, -Math.sin(p));
    const sway = Math.sin(p) * 0.12 * amp;

    return {
      posOffset: { Root: [0, 0.25 + Math.sin(p) * 0.08, kick * 0.12] },
      rotOffset: {
        Spine: [0.06 + Math.cos(p) * 0.06, sway * 0.6, 0],
        Head: [-0.04, -sway * 0.5, 0],
        Tail: [0, Math.sin(p * 2) * 0.28 * amp, 0],
        ArmL_Shoulder: [0.55, 0.45, -0.35],
        ArmL_Elbow: [0.18, 0.25, 0],
        ArmR_Shoulder: [0.55, -0.45, 0.35],
        ArmR_Elbow: [0.18, -0.25, 0],
        LegL_Hip: [kick * 0.95 * amp - recover * 0.25, -kick * 0.35, -recover * 0.28],
        LegL_Knee: [-kick * 0.85 * amp + recover * 0.45, 0, 0],
        LegL_Foot: [kick * 0.4 * amp, 0, 0],
        LegR_Hip: [kick * 0.95 * amp - recover * 0.25, kick * 0.35, recover * 0.28],
        LegR_Knee: [-kick * 0.85 * amp + recover * 0.45, 0, 0],
        LegR_Foot: [kick * 0.4 * amp, 0, 0],
      },
    };
  }

  // 'anf_comer' — quick alert lunge & snap
  const lunge = pulse(u, 0.38, 0.18);
  const swallow = pulse(u, 0.72, 0.18);
  return {
    posOffset: { Root: [0, lunge * 0.06, lunge * 0.2 * amp] },
    rotOffset: {
      Spine: [lunge * 0.24 - swallow * 0.1, 0, 0],
      Head: [lunge * 0.18 - swallow * 0.24, 0, 0],
      ArmL_Shoulder: [-lunge * 0.32, 0, 0],
      ArmR_Shoulder: [-lunge * 0.32, 0, 0],
      LegL_Hip: [lunge * 0.38, 0, 0],
      LegR_Hip: [lunge * 0.38, 0, 0],
    },
  };
}

export function buildAmphibianAnimationClip(
  presetId: AnimationPresetId,
  restTransforms: RestTransformMap,
  params: AnimationParams,
): THREE.AnimationClip {
  const meta =
    ANIMATION_PRESETS.find((p) => p.id === presetId && p.species === 'anfibio') ??
    ANIMATION_PRESETS.find((p) => p.species === 'anfibio')!;

  const duration = meta.duration;
  const sampleCount = 36;
  const times: number[] = [];

  const posBuffers = new Map<AmphBoneName, number[]>();
  const quatBuffers = new Map<AmphBoneName, number[]>();

  for (const name of AMPHIBIAN_BONE_NAMES) {
    if (name === 'Root') posBuffers.set(name, []);
    quatBuffers.set(name, []);
  }

  for (let i = 0; i <= sampleCount; i++) {
    const u = i / sampleCount;
    times.push(u * duration);

    const pose = sampleAmphibianPose(meta.id, i === sampleCount ? 0 : u, params.amplitude);

    for (const name of AMPHIBIAN_BONE_NAMES) {
      const rest = restTransforms.get(name);
      if (!rest) continue;

      if (name === 'Root') {
        const off = pose.posOffset?.Root ?? [0, 0, 0];
        posBuffers.get(name)!.push(
          rest.position.x + off[0],
          rest.position.y + off[1],
          rest.position.z + off[2],
        );
      }

      const rot = pose.rotOffset?.[name] ?? [0, 0, 0];
      _euler.set(rot[0], rot[1], rot[2], 'YXZ');
      _deltaQuat.setFromEuler(_euler);
      _finalQuat.copy(rest.quaternion).multiply(_deltaQuat).normalize();
      quatBuffers.get(name)!.push(_finalQuat.x, _finalQuat.y, _finalQuat.z, _finalQuat.w);
    }
  }

  const tracks: THREE.KeyframeTrack[] = [];
  for (const name of AMPHIBIAN_BONE_NAMES) {
    if (!restTransforms.has(name)) continue;
    if (name === 'Root') {
      tracks.push(
        new THREE.VectorKeyframeTrack(
          `${name}.position`,
          times,
          posBuffers.get(name)!,
          THREE.InterpolateLinear,
        ),
      );
    }
    tracks.push(
      new THREE.QuaternionKeyframeTrack(
        `${name}.quaternion`,
        times,
        quatBuffers.get(name)!,
        THREE.InterpolateLinear,
      ),
    );
  }

  const clip = new THREE.AnimationClip(meta.clipName, duration, tracks);
  clip.optimize();
  return clip;
}
