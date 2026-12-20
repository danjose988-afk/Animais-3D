import * as THREE from 'three';
import {
  ANIMATION_PRESETS,
  AnimationParams,
  AnimationPresetId,
  RigArchetype,
  SpeciesId,
  ZooAnimalId,
} from '../types';
import { buildAmphibianAnimationClip } from './amphibianAnimations';
import { buildZooAnimationClip } from './zooAnimations';

export type RestTransformMap = Map<string, { position: THREE.Vector3; quaternion: THREE.Quaternion }>;

const BONE_NAMES = [
  'Root',
  'Spine',
  'Neck',
  'Head',
  'Tail',
  'WingL_Shoulder',
  'WingL_Elbow',
  'WingL_Tip',
  'WingR_Shoulder',
  'WingR_Elbow',
  'WingR_Tip',
] as const;

type BoneName = (typeof BONE_NAMES)[number];

interface PoseSample {
  posOffset?: Partial<Record<BoneName, [number, number, number]>>;
  rotOffset?: Partial<Record<BoneName, [number, number, number]>>;
}

const _euler = new THREE.Euler();
const _deltaQuat = new THREE.Quaternion();
const _finalQuat = new THREE.Quaternion();

// Ground level offset so feet sit cleanly on the studio floor ring (-1.6)
const GROUND_Y = -1.08;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / Math.max(0.0001, e1 - e0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Smooth bell pulse peaking at 1.0 around center with given half-width */
function pulse(u: number, center: number, width: number): number {
  const d = Math.abs(u - center) / width;
  if (d >= 1) return 0;
  return 0.5 * (1 + Math.cos(d * Math.PI));
}

/** Evaluates a smooth cyclic or transition biomechanical avian pose for phase u in [0, 1] */
function samplePresetPose(
  preset: AnimationPresetId,
  u: number,
  amp: number,
  spread: number,
): PoseSample {
  const tau = Math.PI * 2;
  const p = u * tau;
  const spreadSweep = -spread * 0.22;
  const spreadLift = spread * 0.08;

  if (preset === 'voo') {
    const flapWave = Math.sin(p) + 0.14 * Math.sin(2 * p - 0.55);
    const flapVel = Math.cos(p) + 0.28 * Math.cos(2 * p - 0.55);
    const elbowLag = Math.sin(p - 0.7) + 0.12 * Math.sin(2 * (p - 0.7));
    const tipLag = Math.sin(p - 1.2);

    const shoulderZ = (flapWave * 0.58 + 0.06) * amp + spreadLift;
    const shoulderY = (Math.cos(p) * 0.08 + (1 - flapWave) * 0.03) * amp + spreadSweep;
    const shoulderX = (flapVel * 0.16 + 0.04) * amp;

    const upFactor = Math.max(0, -flapVel);
    const elbowZ = elbowLag * 0.42 * amp;
    const elbowY = upFactor * 0.16 * amp;
    const elbowX = flapVel * 0.12 * amp;

    const tipZ = tipLag * 0.36 * amp;
    const tipY = upFactor * 0.12 * amp;
    const tipX = -Math.sin(p - 0.9) * 0.1 * amp;

    const heaveY = -Math.sin(p + 0.45) * 0.15 * amp;
    const spinePitch = Math.cos(p + 0.2) * 0.06 * amp;
    const headStabilize = -spinePitch * 0.85;

    return {
      posOffset: { Root: [0, heaveY, 0] },
      rotOffset: {
        Spine: [spinePitch, 0, 0],
        Neck: [-spinePitch * 0.35, 0, 0],
        Head: [headStabilize + Math.sin(p) * 0.018, Math.sin(p) * 0.02, 0],
        Tail: [Math.sin(p - 0.6) * 0.07 * amp + 0.02, 0, 0],
        WingL_Shoulder: [shoulderX, shoulderY, shoulderZ],
        WingL_Elbow: [elbowX, elbowY, elbowZ],
        WingL_Tip: [tipX, tipY, tipZ],
        WingR_Shoulder: [shoulderX, -shoulderY, -shoulderZ],
        WingR_Elbow: [elbowX, -elbowY, -elbowZ],
        WingR_Tip: [tipX, -tipY, -tipZ],
      },
    };
  }

  if (preset === 'planar') {
    const slow = Math.sin(p);
    const double = Math.sin(2 * p + 0.4);
    const roll = slow * 0.07 * amp;
    const bob = slow * 0.1 + double * 0.03;

    const shoulderZ = 0.12 + Math.sin(p + 0.3) * 0.05 * amp + spreadLift;
    const shoulderY = 0.04 + spreadSweep;
    const elbowZ = -0.04 + Math.sin(p - 0.4) * 0.04 * amp;
    const tipZ = 0.06 + Math.sin(2 * p) * 0.04 * amp;

    return {
      posOffset: { Root: [Math.sin(p) * 0.06, bob, 0] },
      rotOffset: {
        Spine: [Math.cos(p) * 0.025, Math.sin(p) * 0.025, roll],
        Neck: [0.015, -Math.sin(p) * 0.05, -roll * 0.35],
        Head: [0.025 + Math.sin(2 * p) * 0.018, Math.sin(p) * 0.12, -roll * 0.5],
        Tail: [0.035 + double * 0.025, Math.sin(p) * 0.04, -roll * 0.35],
        WingL_Shoulder: [0.02, shoulderY, shoulderZ],
        WingL_Elbow: [0.01, 0.02, elbowZ],
        WingL_Tip: [-0.02, 0.0, tipZ],
        WingR_Shoulder: [0.02, -shoulderY, -shoulderZ],
        WingR_Elbow: [0.01, -0.02, -elbowZ],
        WingR_Tip: [-0.02, 0.0, -tipZ],
      },
    };
  }

  if (preset === 'pairar') {
    const flap = Math.sin(p);
    const vel = Math.cos(p);
    const lag = Math.sin(p - 0.8);

    const shoulderZ = (flap * 0.66 + 0.15) * amp + spreadLift;
    const shoulderY = -0.14 + Math.cos(p) * 0.2 * amp + spreadSweep;
    const shoulderX = (vel * 0.26 - 0.14) * amp;

    const elbowZ = lag * 0.48 * amp;
    const tipZ = Math.sin(p - 1.35) * 0.4 * amp;

    return {
      posOffset: { Root: [0, -Math.sin(p + 0.3) * 0.09 * amp, Math.cos(p) * 0.025] },
      rotOffset: {
        Spine: [-0.28 + Math.cos(p) * 0.05, 0, 0],
        Neck: [0.18, 0, 0],
        Head: [0.12 + Math.sin(p) * 0.025, Math.sin(p) * 0.025, 0],
        Tail: [-0.14 + Math.sin(p - 0.5) * 0.075 * amp, 0, 0],
        WingL_Shoulder: [shoulderX, shoulderY, shoulderZ],
        WingL_Elbow: [vel * 0.16 * amp, Math.max(0, -vel) * 0.14, elbowZ],
        WingL_Tip: [-vel * 0.14 * amp, 0.06, tipZ],
        WingR_Shoulder: [shoulderX, -shoulderY, -shoulderZ],
        WingR_Elbow: [vel * 0.16 * amp, -Math.max(0, -vel) * 0.14, -elbowZ],
        WingR_Tip: [-vel * 0.14 * amp, -0.06, -tipZ],
      },
    };
  }

  if (preset === 'mergulho') {
    const flutter = Math.sin(4 * p) * 0.028 * amp + Math.sin(6 * p) * 0.01 * amp;
    const sway = Math.sin(p) * 0.04;

    const shoulderZ = -0.24 + flutter * 0.5 + spreadLift * 0.5;
    const shoulderY = 0.44 + sway * 0.18 + spreadSweep;
    const elbowZ = -0.12 + flutter;
    const elbowY = 0.24;
    const tipZ = -0.06 + flutter * 1.2;
    const tipY = 0.14;

    return {
      posOffset: { Root: [sway * 0.4, Math.sin(2 * p) * 0.03, 0] },
      rotOffset: {
        Spine: [0.28 + Math.sin(2 * p) * 0.02, 0, sway * 1.6],
        Neck: [-0.18, 0, 0],
        Head: [-0.12, Math.sin(p) * 0.04, -sway],
        Tail: [0.09 + flutter * 0.6, 0, 0],
        WingL_Shoulder: [0.1, shoulderY, shoulderZ],
        WingL_Elbow: [0.06, elbowY, elbowZ],
        WingL_Tip: [0.03, tipY, tipZ],
        WingR_Shoulder: [0.1, -shoulderY, -shoulderZ],
        WingR_Elbow: [0.06, -elbowY, -elbowZ],
        WingR_Tip: [0.03, -tipY, -tipZ],
      },
    };
  }

  if (preset === 'repouso') {
    const breath = Math.sin(p);
    const look = Math.sin(p) * 0.2 + Math.sin(2 * p - 0.6) * 0.07;
    const tilt = Math.sin(p - 0.5) * 0.1;
    const shoulderZ = -0.36 + breath * 0.035 * amp + spreadLift * 0.5;
    const shoulderY = 0.3 + spreadSweep * 0.6;
    const elbowZ = -0.18 + breath * 0.02 * amp;

    return {
      posOffset: { Root: [0, breath * 0.022, 0] },
      rotOffset: {
        Spine: [-0.06 + breath * 0.02, 0, 0],
        Neck: [0.04, look * 0.35, tilt * 0.28],
        Head: [Math.sin(2 * p) * 0.04, look * 0.72, tilt],
        Tail: [-0.03 + Math.sin(p - 0.4) * 0.035, Math.sin(p) * 0.025, 0],
        WingL_Shoulder: [0.06, shoulderY, shoulderZ],
        WingL_Elbow: [0.03, 0.18, elbowZ],
        WingL_Tip: [0.0, 0.14, -0.12],
        WingR_Shoulder: [0.06, -shoulderY, -shoulderZ],
        WingR_Elbow: [0.03, -0.18, -elbowZ],
        WingR_Tip: [0.0, -0.14, 0.12],
      },
    };
  }

  // --- ZOO GROUND & LANDING ANIMATIONS ---

  // Helper neutral folded wing pose hugging the sides cleanly
  const foldSZ = -0.66 + spreadLift * 0.4;
  const foldSY = 0.68 + spreadSweep * 0.35;
  const foldSX = 0.14;
  const foldEZ = -0.22;
  const foldEY = 0.44;
  const foldTZ = -0.08;
  const foldTY = 0.22;

  if (preset === 'pousar') {
    // Transition: descends from flight -> flares upright with braking wingbeats -> touches down -> folds wings cleanly
    const descend = smoothstep(0.0, 0.68, u);
    const fold = smoothstep(0.6, 0.94, u);
    const brakeWindow = 1 - smoothstep(0.55, 0.78, u);

    const brakeFlap = Math.sin(u * Math.PI * 5.5) * 0.56 * amp * brakeWindow;
    const flarePitch = pulse(u, 0.48, 0.42) * -0.44;
    const settleBob = -pulse(u, 0.72, 0.14) * 0.08;

    const rootY = lerp(0.55, GROUND_Y, descend) + settleBob;
    const rootZ = lerp(-0.35, 0, descend);

    const shoulderZ = lerp(brakeFlap + 0.16, foldSZ, fold);
    const shoulderY = lerp(-0.16 * brakeWindow, foldSY, fold);
    const shoulderX = lerp(-0.18 * brakeWindow, foldSX, fold);
    const elbowZ = lerp(brakeFlap * 0.65, foldEZ, fold);
    const elbowY = lerp(0.04, foldEY, fold);
    const tipZ = lerp(brakeFlap * 0.45, foldTZ, fold);
    const tipY = lerp(0.02, foldTY, fold);

    const spinePitch = lerp(flarePitch, -0.18, fold);

    return {
      posOffset: { Root: [0, rootY, rootZ] },
      rotOffset: {
        Spine: [spinePitch, 0, 0],
        Neck: [-spinePitch * 0.65, 0, 0],
        Head: [-spinePitch * 0.35 + fold * 0.04, 0, 0],
        Tail: [lerp(-0.18 * brakeWindow, 0.02, fold), 0, 0],
        WingL_Shoulder: [shoulderX, shoulderY, shoulderZ],
        WingL_Elbow: [0.06 * fold, elbowY, elbowZ],
        WingL_Tip: [0, tipY, tipZ],
        WingR_Shoulder: [shoulderX, -shoulderY, -shoulderZ],
        WingR_Elbow: [0.06 * fold, -elbowY, -elbowZ],
        WingR_Tip: [0, -tipY, -tipZ],
      },
    };
  }

  if (preset === 'decolar') {
    // Transition: grounded folded -> crouch -> snap wings open & powerful launch stroke -> airborne flight pose
    const crouch = pulse(u, 0.16, 0.18);
    const lift = smoothstep(0.24, 0.96, u);
    const unfold = smoothstep(0.18, 0.44, u);
    const launchFlap = Math.sin(clamp01((u - 0.22) / 0.78) * Math.PI * 3.0) * 0.66 * amp * unfold;

    const rootY = GROUND_Y - crouch * 0.12 + lift * 1.48;
    const rootZ = lift * 0.32;

    const shoulderZ = lerp(foldSZ, launchFlap + 0.14, unfold);
    const shoulderY = lerp(foldSY, -0.06 + Math.cos(u * Math.PI * 4) * 0.12 * unfold, unfold);
    const shoulderX = lerp(foldSX, 0.14 * unfold, unfold);
    const elbowZ = lerp(foldEZ, launchFlap * 0.62, unfold);
    const elbowY = lerp(foldEY, 0.05, unfold);
    const tipZ = lerp(foldTZ, launchFlap * 0.44, unfold);
    const tipY = lerp(foldTY, 0.02, unfold);

    const spinePitch = lerp(-0.18, 0.02, lift) + crouch * 0.24 - pulse(u, 0.46, 0.26) * 0.2;

    return {
      posOffset: { Root: [0, rootY, rootZ] },
      rotOffset: {
        Spine: [spinePitch, 0, 0],
        Neck: [-spinePitch * 0.5, 0, 0],
        Head: [-spinePitch * 0.4, 0, 0],
        Tail: [lerp(0.02, 0.05, lift) - crouch * 0.1, 0, 0],
        WingL_Shoulder: [shoulderX, shoulderY, shoulderZ],
        WingL_Elbow: [0.05 * (1 - unfold), elbowY, elbowZ],
        WingL_Tip: [0, tipY, tipZ],
        WingR_Shoulder: [shoulderX, -shoulderY, -shoulderZ],
        WingR_Elbow: [0.05 * (1 - unfold), -elbowY, -elbowZ],
        WingR_Tip: [0, -tipY, -tipZ],
      },
    };
  }

  if (preset === 'chao') {
    // Calm standing/perched idle on ground with folded wings, subtle breathing & curious looks
    const breath = Math.sin(p);
    const lookYaw = Math.sin(p) * 0.28 + Math.sin(2 * p - 0.8) * 0.1;
    const lookTilt = Math.sin(p - 0.6) * 0.12;
    const twitch = pulse((u * 2) % 1, 0.72, 0.12) * 0.06;

    return {
      posOffset: { Root: [0, GROUND_Y + breath * 0.018, 0] },
      rotOffset: {
        Spine: [-0.2 + breath * 0.018, Math.sin(p) * 0.02, 0],
        Neck: [0.12, lookYaw * 0.4, lookTilt * 0.28],
        Head: [0.06 + Math.sin(2 * p) * 0.03, lookYaw * 0.82, lookTilt],
        Tail: [0.03 + twitch + breath * 0.02, Math.sin(p) * 0.04, 0],
        WingL_Shoulder: [foldSX, foldSY, foldSZ + breath * 0.025],
        WingL_Elbow: [0.04, foldEY, foldEZ],
        WingL_Tip: [0, foldTY, foldTZ],
        WingR_Shoulder: [foldSX, -foldSY, -(foldSZ + breath * 0.025)],
        WingR_Elbow: [0.04, -foldEY, -foldEZ],
        WingR_Tip: [0, -foldTY, -foldTZ],
      },
    };
  }

  if (preset === 'comer') {
    // Pecking / foraging on the ground: bends down, two brisk pecks, looks up slightly to chew
    const bendDown = smoothstep(0.06, 0.24, u) * (1 - smoothstep(0.66, 0.86, u));
    const peck1 = pulse(u, 0.34, 0.09);
    const peck2 = pulse(u, 0.54, 0.09);
    const peck = (peck1 + peck2) * 0.28 * amp;
    const lookUp = pulse(u, 0.9, 0.14) * 0.08;
    const chewNod = pulse(u, 0.86, 0.14) * Math.sin(p * 6) * 0.04;

    const spinePitch = -0.18 + bendDown * 0.58 + peck * 0.45 - lookUp * 0.2;
    const neckPitch = 0.08 + bendDown * 0.36 + peck * 0.5;
    const headPitch = 0.06 + peck * 0.3 + chewNod;
    const wingShrug = bendDown * 0.04;

    return {
      posOffset: {
        Root: [0, GROUND_Y - bendDown * 0.09 - peck * 0.06, bendDown * 0.08],
      },
      rotOffset: {
        Spine: [spinePitch, Math.sin(p) * 0.04, 0],
        Neck: [neckPitch, Math.sin(p * 2) * 0.06, 0],
        Head: [headPitch, lookUp * 1.4, Math.sin(p) * 0.04],
        // Tail pitches slightly upward to counterbalance bending forward
        Tail: [0.03 - bendDown * 0.14 - peck * 0.1, 0, 0],
        WingL_Shoulder: [foldSX, foldSY - wingShrug, foldSZ + wingShrug],
        WingL_Elbow: [0.04, foldEY, foldEZ],
        WingL_Tip: [0, foldTY, foldTZ],
        WingR_Shoulder: [foldSX, -(foldSY - wingShrug), -(foldSZ + wingShrug)],
        WingR_Elbow: [0.04, -foldEY, -foldEZ],
        WingR_Tip: [0, -foldTY, -foldTZ],
      },
    };
  }

  // 'beber' — realistic bird drinking: lowers smoothly to water, sips gently twice, lifts head UP to swallow!
  const lower = smoothstep(0.06, 0.26, u) * (1 - smoothstep(0.56, 0.72, u));
  const sip = (pulse(u, 0.36, 0.08) + pulse(u, 0.5, 0.08)) * 0.12 * amp;
  const swallowTilt = pulse(u, 0.82, 0.16);

  const spinePitch = -0.18 + lower * 0.48 + sip * 0.3 - swallowTilt * 0.22;
  const neckPitch = 0.08 + lower * 0.32 + sip * 0.35 - swallowTilt * 0.26;
  const headPitch = 0.04 + lower * 0.16 - swallowTilt * 0.42;

  return {
    posOffset: {
      Root: [0, GROUND_Y - lower * 0.08 - sip * 0.04 + swallowTilt * 0.03, lower * 0.06],
    },
    rotOffset: {
      Spine: [spinePitch, 0, 0],
      Neck: [neckPitch, 0, 0],
      Head: [headPitch, Math.sin(p) * 0.04, 0],
      Tail: [0.02 - lower * 0.12 + swallowTilt * 0.06, 0, 0],
      WingL_Shoulder: [foldSX, foldSY, foldSZ + lower * 0.03],
      WingL_Elbow: [0.04, foldEY, foldEZ],
      WingL_Tip: [0, foldTY, foldTZ],
      WingR_Shoulder: [foldSX, -foldSY, -(foldSZ + lower * 0.03)],
      WingR_Elbow: [0.04, -foldEY, -foldEZ],
      WingR_Tip: [0, -foldTY, -foldTZ],
    },
  };
}

/** Builds a real Three.js AnimationClip for the given preset, baked cleanly relative to rest transforms */
export function buildAnimationClip(
  presetId: AnimationPresetId,
  restTransforms: RestTransformMap,
  params: AnimationParams,
  rigType: RigArchetype = 'ave',
  animalId?: ZooAnimalId,
): THREE.AnimationClip {
  if (presetId.startsWith('anf_')) {
    return buildAmphibianAnimationClip(presetId, restTransforms, params);
  }
  if (
    presetId.startsWith('mam_') ||
    presetId.startsWith('rep_') ||
    presetId.startsWith('pei_')
  ) {
    return buildZooAnimationClip(presetId, restTransforms, params, rigType, animalId);
  }
  const meta = ANIMATION_PRESETS.find((p) => p.id === presetId) ?? ANIMATION_PRESETS[0];
  const duration = meta.duration;
  const sampleCount = 44;
  const times: number[] = [];

  const posBuffers = new Map<BoneName, number[]>();
  const quatBuffers = new Map<BoneName, number[]>();

  for (const name of BONE_NAMES) {
    if (name === 'Root') posBuffers.set(name, []);
    quatBuffers.set(name, []);
  }

  for (let i = 0; i <= sampleCount; i++) {
    const u = i / sampleCount;
    const t = u * duration;
    times.push(t);

    // One-shot transitions (Pousar / Decolar) end strictly at u = 1 so they finish in the target state!
    const evalU = meta.loopOnce ? u : i === sampleCount ? 0 : u;
    const pose = samplePresetPose(presetId, evalU, params.amplitude, params.spread);

    for (const name of BONE_NAMES) {
      const rest = restTransforms.get(name);
      if (!rest) continue;

      if (name === 'Root') {
        const off = pose.posOffset?.Root ?? [0, 0, 0];
        const buf = posBuffers.get(name)!;
        buf.push(rest.position.x + off[0], rest.position.y + off[1], rest.position.z + off[2]);
      }

      const rot = pose.rotOffset?.[name] ?? [0, 0, 0];
      _euler.set(rot[0], rot[1], rot[2], 'YXZ');
      _deltaQuat.setFromEuler(_euler);
      _finalQuat.copy(rest.quaternion).multiply(_deltaQuat).normalize();

      const qBuf = quatBuffers.get(name)!;
      qBuf.push(_finalQuat.x, _finalQuat.y, _finalQuat.z, _finalQuat.w);
    }
  }

  const tracks: THREE.KeyframeTrack[] = [];

  for (const name of BONE_NAMES) {
    if (!restTransforms.has(name)) continue;

    if (name === 'Root') {
      const pTrack = new THREE.VectorKeyframeTrack(
        `${name}.position`,
        times,
        posBuffers.get(name)!,
        THREE.InterpolateLinear,
      );
      tracks.push(pTrack);
    }

    const qTrack = new THREE.QuaternionKeyframeTrack(
      `${name}.quaternion`,
      times,
      quatBuffers.get(name)!,
      THREE.InterpolateLinear,
    );
    tracks.push(qTrack);
  }

  const clip = new THREE.AnimationClip(meta.clipName, duration, tracks);
  clip.optimize();
  return clip;
}

/** Builds all game-ready animation clips for the active species for embedding inside an exported GLB */
export function buildAllAnimationClips(
  restTransforms: RestTransformMap,
  params: AnimationParams,
  species: SpeciesId = 'ave',
  rigType: RigArchetype = 'ave',
  animalId?: ZooAnimalId,
): THREE.AnimationClip[] {
  return ANIMATION_PRESETS.filter((p) => p.species === species).map((preset) =>
    buildAnimationClip(preset.id, restTransforms, params, rigType, animalId),
  );
}
