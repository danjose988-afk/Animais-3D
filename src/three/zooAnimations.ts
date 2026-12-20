import * as THREE from 'three';
import {
  ANIMATION_PRESETS,
  AnimationParams,
  AnimationPresetId,
  RigArchetype,
  ZooAnimalId,
} from '../types';
import { RestTransformMap } from './animations';

const QUADRUPED_BONES = [
  'Root', 'Spine', 'Neck', 'Head', 'Tail',
  'ArmL_Shoulder', 'ArmL_Elbow', 'ArmL_Hand',
  'ArmR_Shoulder', 'ArmR_Elbow', 'ArmR_Hand',
  'LegL_Hip', 'LegL_Knee', 'LegL_Foot',
  'LegR_Hip', 'LegR_Knee', 'LegR_Foot',
] as const;

function getSerpentChainFromRest(restTransforms: RestTransformMap): string[] {
  const spines: { num: number; name: string }[] = [];
  restTransforms.forEach((_, name) => {
    if (name.startsWith('Spine')) {
      const n = parseInt(name.slice(5), 10);
      if (Number.isFinite(n)) spines.push({ num: n, name });
    }
  });
  spines.sort((a, b) => a.num - b.num);
  const chain: string[] = [];
  if (restTransforms.has('Head')) chain.push('Head');
  for (const s of spines) chain.push(s.name);
  if (restTransforms.has('Tail1')) chain.push('Tail1');
  if (restTransforms.has('Tail2')) chain.push('Tail2');
  return chain;
}

const AQUATIC_BONES = [
  'Root', 'Head', 'Spine', 'Tail1', 'Tail2', 'TailFin', 'FinL', 'FinR', 'DorsalFin',
] as const;

interface GenericPose {
  posOffset?: Record<string, [number, number, number]>;
  rotOffset?: Record<string, [number, number, number]>;
}

const _euler = new THREE.Euler();
const _deltaQuat = new THREE.Quaternion();
const _finalQuat = new THREE.Quaternion();

function pulse(u: number, center: number, width: number): number {
  const d = Math.abs(u - center) / width;
  if (d >= 1) return 0;
  return 0.5 * (1 + Math.cos(d * Math.PI));
}

function sampleQuadrupedPose(preset: AnimationPresetId, u: number, amp: number): GenericPose {
  const p = u * Math.PI * 2;
  const breath = Math.sin(p);

  if (preset === 'mam_parado' || preset === 'rep_parado') {
    const isRep = preset === 'rep_parado';
    return {
      posOffset: { Root: [0, breath * (isRep ? 0.008 : 0.018), 0] },
      rotOffset: {
        Spine: [breath * 0.018, 0, 0],
        Neck: [breath * 0.025, Math.sin(p) * 0.07, 0],
        Head: [breath * 0.02, Math.sin(p) * 0.14, Math.sin(p * 0.5) * 0.04],
        Tail: [0, Math.sin(p) * (isRep ? 0.18 : 0.22) * amp, 0],
      },
    };
  }

  if (preset === 'mam_andar' || preset === 'rep_rastejar') {
    const isRep = preset === 'rep_rastejar';
    const swing = Math.sin(p);
    const liftA = Math.max(0, Math.cos(p));
    const liftB = Math.max(0, -Math.cos(p));
    const step = (isRep ? 0.26 : 0.34) * amp;

    return {
      posOffset: { Root: [0, Math.abs(Math.sin(p)) * (isRep ? 0.02 : 0.04), 0] },
      rotOffset: {
        Spine: [0, swing * (isRep ? 0.12 : 0.05) * amp, swing * 0.025],
        Neck: [0.02, -swing * 0.06, 0],
        Head: [Math.sin(2 * p) * 0.025, -swing * 0.06, 0],
        Tail: [0, -swing * (isRep ? 0.32 : 0.18) * amp, 0],
        ArmL_Shoulder: [swing * step, 0, liftA * 0.12],
        ArmL_Elbow: [-liftA * 0.32 * amp, 0, 0],
        LegR_Hip: [swing * step, 0, -liftA * 0.1],
        LegR_Knee: [-liftA * 0.28 * amp, 0, 0],
        ArmR_Shoulder: [-swing * step, 0, -liftB * 0.12],
        ArmR_Elbow: [-liftB * 0.32 * amp, 0, 0],
        LegL_Hip: [-swing * step, 0, liftB * 0.1],
        LegL_Knee: [-liftB * 0.28 * amp, 0, 0],
      },
    };
  }

  if (preset === 'mam_correr') {
    const bound = Math.sin(p);
    const backBound = Math.sin(p - Math.PI * 0.85);
    const s = 0.56 * amp;
    return {
      posOffset: { Root: [0, Math.max(0, Math.sin(p * 2)) * 0.14 * amp, 0] },
      rotOffset: {
        Spine: [bound * 0.16 * amp, 0, 0],
        Neck: [-bound * 0.12 * amp, 0, 0],
        Head: [-bound * 0.06 * amp, 0, 0],
        Tail: [-0.14 + bound * 0.18 * amp, 0, 0],
        ArmL_Shoulder: [bound * s, 0, 0],
        ArmL_Elbow: [Math.max(0, -Math.cos(p)) * -0.58 * amp, 0, 0],
        ArmR_Shoulder: [bound * s * 0.92, 0, 0],
        ArmR_Elbow: [Math.max(0, -Math.cos(p)) * -0.52 * amp, 0, 0],
        LegL_Hip: [backBound * s, 0, 0],
        LegL_Knee: [Math.max(0, Math.cos(p)) * 0.45 * amp, 0, 0],
        LegR_Hip: [backBound * s * 0.92, 0, 0],
        LegR_Knee: [Math.max(0, Math.cos(p)) * 0.42 * amp, 0, 0],
      },
    };
  }

  if (preset === 'rep_enrolada') {
    const b = Math.sin(p);
    return {
      posOffset: { Root: [0, -0.14 + b * 0.012, 0] },
      rotOffset: {
        Spine: [0.04 + b * 0.015, 0.25, 0],
        Neck: [-0.08, -0.25, 0],
        Head: [0.08, Math.sin(p) * 0.14, 0.04],
        Tail: [0, 0.48 + Math.sin(p) * 0.08, 0],
      },
    };
  }

  if (preset === 'rep_alerta') {
    const look = Math.sin(p) * 0.22;
    return {
      posOffset: { Root: [0, 0.08 + Math.sin(p * 2) * 0.012, 0] },
      rotOffset: {
        Spine: [-0.14, 0, 0],
        Neck: [-0.22, look * 0.5, 0],
        Head: [0.18, look, 0],
        Tail: [0, Math.sin(p) * 0.24 * amp, 0],
      },
    };
  }

  if (preset === 'mam_comer' || preset === 'rep_comer' || preset === 'mam_beber' || preset === 'rep_beber') {
    const isDrink = preset === 'mam_beber' || preset === 'rep_beber';
    const lower = Math.sin(u * Math.PI);
    const nod = (pulse(u, 0.36, 0.12) + pulse(u, 0.58, 0.12)) * 0.22 * amp;
    return {
      posOffset: { Root: [0, -lower * 0.06, 0] },
      rotOffset: {
        Spine: [lower * 0.22, 0, 0],
        Neck: [lower * (isDrink ? 0.58 : 0.62) + nod * 0.6, 0, 0],
        Head: [lower * 0.18 + (isDrink ? -pulse(u, 0.85, 0.14) * 0.32 : nod), Math.sin(p) * 0.08, 0],
        Tail: [-0.08, Math.sin(p) * 0.14, 0],
      },
    };
  }

  if (preset === 'mam_deitar') {
    const b = Math.sin(p);
    return {
      posOffset: { Root: [0, -0.36 + b * 0.015, 0] },
      rotOffset: {
        Spine: [0.06 + b * 0.02, 0, 0],
        Neck: [-0.14, 0.1, 0],
        Head: [0.1, Math.sin(p) * 0.14, 0.08],
        Tail: [0, Math.sin(p) * 0.1, 0],
        ArmL_Shoulder: [-0.65, 0, 0.15],
        ArmL_Elbow: [1.15, 0, 0],
        ArmR_Shoulder: [-0.65, 0, -0.15],
        ArmR_Elbow: [1.15, 0, 0],
        LegL_Hip: [0.55, 0, 0.15],
        LegL_Knee: [-1.05, 0, 0],
        LegR_Hip: [0.55, 0, -0.15],
        LegR_Knee: [-1.05, 0, 0],
      },
    };
  }

  if (preset === 'rep_bote') {
    const coil = pulse(u, 0.26, 0.18);
    const strike = pulse(u, 0.54, 0.14);
    return {
      posOffset: { Root: [0, strike * 0.08, (strike * 0.42 - coil * 0.16) * amp] },
      rotOffset: {
        Spine: [coil * -0.1 + strike * 0.16, 0, 0],
        Neck: [coil * -0.25 + strike * 0.35, 0, 0],
        Head: [strike * 0.18, 0, 0],
        Tail: [0, Math.sin(p * 2) * 0.32 * amp, 0],
      },
    };
  }

  // rep_nadar on quadruped (Jacaré)
  const wave = Math.sin(p);
  return {
    posOffset: { Root: [0, 0.32 + Math.sin(p) * 0.06, 0] },
    rotOffset: {
      Spine: [0, wave * 0.14 * amp, 0],
      Head: [0, -wave * 0.12 * amp, 0],
      Tail: [0, -Math.sin(p - 0.8) * 0.48 * amp, 0],
      ArmL_Shoulder: [0.95, 0.2, 0.28],
      ArmR_Shoulder: [0.95, -0.2, -0.28],
      LegL_Hip: [1.05, 0.2, 0.25],
      LegR_Hip: [1.05, -0.2, -0.25],
    },
  };
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const _tmpQuatA = new THREE.Quaternion();
const _tmpQuatB = new THREE.Quaternion();
const _tmpParentInv = new THREE.Quaternion();

interface SerpentFrame {
  chain: string[];
  arcS: number[];
  midIdx: number;
  forwardDir: THREE.Vector3;
  sideDir: THREE.Vector3;
  liftAxis: THREE.Vector3;
  /** True when rest geometry is already wide/coiled so Enrolada breathes gently instead of over-spiraling */
  alreadyCoiled: boolean;
}

/**
 * Computes exact rest-pose geometry metrics for a serpent chain whose hierarchy
 * branches outward from midIdx (Root -> mid -> ... -> Head, mid -> ... -> Tail2).
 * Using true horizontal forwardDir and liftAxis = forwardDir x Y guarantees
 * Alerta/Beber/Bote ALWAYS move straight UP/DOWN regardless of how the GLB faces.
 */
function computeSerpentFrame(
  restTransforms: RestTransformMap,
  chain: string[],
): SerpentFrame {
  const count = chain.length;
  const midIdx = Math.floor(count / 2);
  const restPos = new Map<string, THREE.Vector3>();

  const rootPos = restTransforms.get('Root')?.position ?? new THREE.Vector3();
  const midPos = rootPos.clone().add(restTransforms.get(chain[midIdx])?.position ?? new THREE.Vector3());
  restPos.set(chain[midIdx], midPos);

  // Forward branch: midIdx - 1 -> ... -> 0 (Head)
  for (let i = midIdx - 1; i >= 0; i--) {
    const prev = restPos.get(chain[i + 1])!;
    const rel = restTransforms.get(chain[i])?.position ?? new THREE.Vector3();
    restPos.set(chain[i], prev.clone().add(rel));
  }
  // Backward branch: midIdx + 1 -> ... -> count - 1 (Tail2)
  for (let i = midIdx + 1; i < count; i++) {
    const prev = restPos.get(chain[i - 1])!;
    const rel = restTransforms.get(chain[i])?.position ?? new THREE.Vector3();
    restPos.set(chain[i], prev.clone().add(rel));
  }

  // Normalized cumulative arc length s in [0, 1] from Head (0) to Tail (1)
  const arcCum: number[] = [0];
  let totalLen = 0;
  for (let i = 1; i < count; i++) {
    totalLen += restPos.get(chain[i])!.distanceTo(restPos.get(chain[i - 1])!);
    arcCum.push(totalLen);
  }
  const arcS =
    totalLen > 1e-4
      ? arcCum.map((d) => d / totalLen)
      : chain.map((_, i) => (count <= 1 ? 0 : i / (count - 1)));

  // Determine true horizontal forward heading from the front neck segment -> Head
  const neckIdx = Math.min(count - 1, Math.max(1, Math.floor(count * 0.28)));
  const headP = restPos.get(chain[0]) ?? new THREE.Vector3(0, 0, 1);
  const neckP = restPos.get(chain[neckIdx]) ?? new THREE.Vector3(0, 0, 0);
  const tailP = restPos.get(chain[count - 1]) ?? new THREE.Vector3(0, 0, -1);

  const forwardDir = new THREE.Vector3(headP.x - neckP.x, 0, headP.z - neckP.z);
  if (forwardDir.lengthSq() < 1e-4) {
    forwardDir.set(headP.x - tailP.x, 0, headP.z - tailP.z);
  }
  if (forwardDir.lengthSq() < 1e-4) {
    forwardDir.set(0, 0, 1);
  } else {
    forwardDir.normalize();
  }

  // Right-hand rule: axis = forwardDir x WORLD_UP rotates forwardDir straight UP toward +Y
  const liftAxis = new THREE.Vector3(-forwardDir.z, 0, forwardDir.x).normalize();
  // Lateral perpendicular vector (left of forwardDir in XZ)
  const sideDir = new THREE.Vector3(forwardDir.z, 0, -forwardDir.x).normalize();

  // Detect whether the uploaded snake is already strongly coiled (chord << arc length)
  const straightChord = headP.distanceTo(tailP);
  const alreadyCoiled = totalLen > 0.5 && straightChord / totalLen < 0.56;

  return { chain, arcS, midIdx, forwardDir, sideDir, liftAxis, alreadyCoiled };
}

interface SerpentWorldSample {
  rootOffset: [number, number, number];
  /** Desired world orientation change per bone along chain (0=Head .. count-1=Tail) */
  worldYaws: number[];
  /** Desired world elevation angle (radians UP around liftAxis) per bone */
  worldPitches: number[];
}

function sampleSerpentWorldPose(
  preset: AnimationPresetId,
  u: number,
  amp: number,
  frame: SerpentFrame,
): SerpentWorldSample {
  const p = u * Math.PI * 2;
  const count = frame.chain.length;
  const worldYaws = new Array<number>(count).fill(0);
  const worldPitches = new Array<number>(count).fill(0);
  const fDir = frame.forwardDir;
  const sDir = frame.sideDir;

  if (preset === 'rep_enrolada') {
    const breath = Math.sin(p);
    const look = Math.sin(p) * 0.16 + Math.sin(2 * p) * 0.05;
    // If the model is already coiled at rest, keep a gentle breathing coil instead of twisting into a knot
    const coilSpan = frame.alreadyCoiled ? 0.35 * amp : 4.9 * Math.min(1.1, Math.max(0.8, amp));
    for (let i = 0; i < count; i++) {
      const s = frame.arcS[i];
      if (i === 0) {
        worldYaws[i] = look;
        worldPitches[i] = 0.06 + breath * 0.025;
      } else {
        // Monotonic world yaw curl from Head to Tail creates a seamless spiral at ANY bone count
        worldYaws[i] = s * coilSpan + Math.sin(p - s * 2.5) * 0.05 * amp;
        worldPitches[i] = s < 0.22 ? (1 - s / 0.22) * (0.12 + breath * 0.02) : 0;
      }
    }
    return {
      rootOffset: [0, breath * 0.015, 0],
      worldYaws,
      worldPitches,
    };
  }

  if (preset === 'rep_alerta') {
    // Front third rises smoothly straight UP toward the sky; Head stays level facing forward & scanning
    const scan = Math.sin(p) * 0.22 * Math.min(1.25, amp);
    const neckSway = Math.sin(p - 0.5) * 0.09 * amp;
    const breath = Math.sin(p * 2) * 0.025;
    const maxLift = 1.18 * Math.min(1.2, Math.max(0.75, amp)); // ~68° upright!

    for (let i = 0; i < count; i++) {
      const s = frame.arcS[i];
      if (i === 0) {
        // Level head horizontally facing forward while scanning left/right
        worldPitches[i] = 0.08 + breath;
        worldYaws[i] = scan;
      } else if (s < 0.44) {
        // Smooth upright neck curve peaking cleanly around mid-neck and dropping to 0 on the ground
        const t = (s - 0.04) / 0.4;
        const bell = Math.max(0, Math.sin(Math.max(0, Math.min(1, t)) * Math.PI));
        worldPitches[i] = maxLift * Math.pow(bell, 0.72) + breath;
        worldYaws[i] = neckSway * (1 - s / 0.44);
      } else {
        // Lower body rests firmly on the ground in a calm gentle S-anchor
        const tailS = (s - 0.44) / 0.56;
        worldPitches[i] = 0;
        worldYaws[i] = Math.sin(tailS * Math.PI * 1.6 + 0.3) * 0.22 * amp;
      }
    }
    return {
      rootOffset: [0, 0.02 + breath * 0.25, 0],
      worldYaws,
      worldPitches,
    };
  }

  if (preset === 'rep_beber') {
    // Lowers front third straight DOWN toward water, sips twice, lifts slightly to swallow
    const lower = Math.sin(u * Math.PI);
    const sip = (pulse(u, 0.36, 0.09) + pulse(u, 0.54, 0.09)) * 0.16 * amp;
    const swallow = pulse(u, 0.84, 0.14);
    for (let i = 0; i < count; i++) {
      const s = frame.arcS[i];
      if (i === 0) {
        worldPitches[i] = (-lower * 0.28 - sip + swallow * 0.34) * Math.min(1.2, amp);
        worldYaws[i] = Math.sin(p) * 0.05;
      } else if (s < 0.38) {
        const bell = Math.sin((s / 0.38) * Math.PI);
        worldPitches[i] = (-lower * 0.46 + swallow * 0.26 - sip * 0.3) * bell * Math.min(1.2, amp);
        worldYaws[i] = Math.sin(p - s * 4) * 0.04;
      } else {
        worldYaws[i] = Math.sin(p * 0.5 - s * Math.PI * 2) * 0.14 * amp;
      }
    }
    return {
      rootOffset: [
        fDir.x * lower * 0.06,
        -lower * 0.015 + swallow * 0.025,
        fDir.z * lower * 0.06,
      ],
      worldYaws,
      worldPitches,
    };
  }

  if (preset === 'rep_bote') {
    const coil = pulse(u, 0.28, 0.2);
    const strike = pulse(u, 0.54, 0.14);
    for (let i = 0; i < count; i++) {
      const s = frame.arcS[i];
      if (i === 0) {
        worldPitches[i] = coil * 0.12 - strike * 0.08;
        worldYaws[i] = Math.sin(p) * 0.05;
      } else if (s < 0.36) {
        const bell = Math.sin((s / 0.36) * Math.PI);
        worldPitches[i] = (coil * 0.85 - strike * 0.38) * bell * Math.min(1.25, amp);
      } else {
        worldYaws[i] = Math.sin(p - s * Math.PI * 2.4) * 0.28 * amp;
      }
    }
    const push = (strike * 0.52 - coil * 0.22) * amp;
    return {
      rootOffset: [fDir.x * push, coil * 0.1, fDir.z * push],
      worldYaws,
      worldPitches,
    };
  }

  if (preset === 'rep_comer') {
    const snap = pulse(u, 0.42, 0.16);
    for (let i = 0; i < count; i++) {
      const s = frame.arcS[i];
      if (i === 0) {
        worldPitches[i] = -snap * 0.28;
        worldYaws[i] = Math.sin(p) * 0.06;
      } else if (s < 0.34) {
        const bell = Math.sin((s / 0.34) * Math.PI);
        worldPitches[i] = snap * 0.32 * bell;
      } else {
        worldYaws[i] = Math.sin(p - s * Math.PI * 2) * 0.18 * amp;
      }
    }
    const push = snap * 0.18 * amp;
    return {
      rootOffset: [fDir.x * push, snap * 0.05, fDir.z * push],
      worldYaws,
      worldPitches,
    };
  }

  // Realistic lateral undulation ('rep_rastejar', 'rep_nadar', 'rep_parado'):
  // - Head stays STABILIZED almost straight ahead (tiny natural ~5° sway, NEVER whipping wildly!)
  // - Neck, mid-body, and tail perform sweeping traveling S-waves in WORLD space
  // - Root glides side-to-side along sideDir so the middle of the body actively moves!
  const isParado = preset === 'rep_parado';
  const isSwim = preset === 'rep_nadar';
  const waveAmp = (isParado ? 0.16 : isSwim ? 0.68 : 0.72) * Math.min(1.45, amp);
  const headStabilizedMax = (isParado ? 0.04 : 0.095) * Math.min(1.0, amp);
  const waveFreq = Math.PI * 3.1; // ~1.55 full S-waves along the snake's body

  for (let i = 0; i < count; i++) {
    const s = frame.arcS[i];
    // Smooth head stabilization ramp: 0 at head (tiny steady gaze), full wave through neck & mid-body
    const bodyEnv = Math.min(1, Math.pow(s / 0.2, 1.35)) * (0.72 + Math.sin(s * Math.PI) * 0.36);
    const wave = Math.sin(p - s * waveFreq);
    const headSteady = Math.sin(p) * headStabilizedMax;
    worldYaws[i] = headSteady * (1 - bodyEnv) + wave * waveAmp * bodyEnv;
    worldPitches[i] = isParado ? (s < 0.18 ? (1 - s / 0.18) * Math.sin(p) * 0.03 : 0) : 0;
  }

  // Glide the midpoint laterally in sync with the wave at s = arcS[midIdx]
  const midS = frame.arcS[frame.midIdx] ?? 0.5;
  const glideAmp = (isParado ? 0.015 : isSwim ? 0.22 : 0.24) * Math.min(1.35, amp);
  const glide = -Math.cos(p - midS * waveFreq) * glideAmp;
  return {
    rootOffset: [
      sDir.x * glide,
      isSwim ? 0.42 + Math.sin(p) * 0.06 : 0,
      sDir.z * glide,
    ],
    worldYaws,
    worldPitches,
  };
}

function sampleAquaticPose(
  preset: AnimationPresetId,
  u: number,
  amp: number,
  isBoto: boolean,
): GenericPose {
  const p = u * Math.PI * 2;
  const intensity =
    preset === 'pei_rapido' ? 1.45 : preset === 'pei_parado' ? 0.36 : 0.95;
  const w = 0.28 * amp * intensity;
  const turn = preset === 'pei_virar' ? Math.sin(p) * 0.38 : 0;

  if (isBoto) {
    // River dolphin (cetacean): graceful VERTICAL pitch fluke wave!
    return {
      posOffset: { Root: [0, Math.sin(p) * 0.14 * intensity, 0] },
      rotOffset: {
        Spine: [Math.sin(p) * w * 0.38, turn, turn * -0.45],
        Head: [-Math.sin(p) * w * 0.25, turn * 0.4, 0],
        Tail1: [Math.sin(p - 0.8) * w * 0.95, 0, 0],
        Tail2: [Math.sin(p - 1.6) * w * 1.25, 0, 0],
        TailFin: [Math.sin(p - 2.3) * w * 1.35, 0, 0],
        FinL: [Math.sin(p) * 0.16, 0, 0.12 + Math.cos(p) * 0.12],
        FinR: [Math.sin(p) * 0.16, 0, -0.12 - Math.cos(p) * 0.12],
      },
    };
  }

  // Pirarucu (fish): classic HORIZONTAL lateral tail wave!
  return {
    posOffset: { Root: [Math.sin(p) * 0.06 * intensity, Math.sin(p * 0.5) * 0.05, 0] },
    rotOffset: {
      Spine: [0, Math.sin(p) * w * 0.4 + turn, turn * -0.2],
      Head: [0, -Math.sin(p) * w * 0.22 + turn * 0.35, 0],
      Tail1: [0, Math.sin(p - 0.9) * w * 1.05, 0],
      Tail2: [0, Math.sin(p - 1.75) * w * 1.28, 0],
      TailFin: [0, Math.sin(p - 2.5) * w * 1.45, 0],
      FinL: [0, Math.sin(p) * 0.22, Math.cos(p) * 0.1],
      FinR: [0, -Math.sin(p) * 0.22, -Math.cos(p) * 0.1],
    },
  };
}

export function buildZooAnimationClip(
  presetId: AnimationPresetId,
  restTransforms: RestTransformMap,
  params: AnimationParams,
  rigType: RigArchetype,
  animalId?: ZooAnimalId,
): THREE.AnimationClip {
  const meta =
    ANIMATION_PRESETS.find((p) => p.id === presetId) ?? ANIMATION_PRESETS[0];
  const serpentChain = rigType === 'serpente' ? getSerpentChainFromRest(restTransforms) : [];
  const serpentFrame =
    rigType === 'serpente' && serpentChain.length >= 2
      ? computeSerpentFrame(restTransforms, serpentChain)
      : null;

  const boneNames: readonly string[] =
    rigType === 'serpente'
      ? ['Root', ...serpentChain]
      : rigType === 'aquatico'
        ? AQUATIC_BONES
        : QUADRUPED_BONES;

  const duration = meta.duration;
  const sampleCount = 44;
  const times: number[] = [];

  const posBuffers = new Map<string, number[]>();
  const quatBuffers = new Map<string, number[]>();

  for (const name of boneNames) {
    if (name === 'Root') posBuffers.set(name, []);
    quatBuffers.set(name, []);
  }

  const isBoto = animalId === 'boto_rosa';
  const desiredWorldQuats: THREE.Quaternion[] = serpentChain.map(() => new THREE.Quaternion());
  const rootWorldQuat = new THREE.Quaternion();

  for (let i = 0; i <= sampleCount; i++) {
    const u = i / sampleCount;
    times.push(u * duration);
    const evalU = i === sampleCount ? 0 : u;

    if (rigType === 'serpente' && serpentFrame) {
      const sample = sampleSerpentWorldPose(presetId, evalU, params.amplitude, serpentFrame);
      const rootRest = restTransforms.get('Root');
      if (rootRest) {
        posBuffers.get('Root')!.push(
          rootRest.position.x + sample.rootOffset[0],
          rootRest.position.y + sample.rootOffset[1],
          rootRest.position.z + sample.rootOffset[2],
        );
        rootWorldQuat.copy(rootRest.quaternion);
        quatBuffers.get('Root')!.push(
          rootWorldQuat.x,
          rootWorldQuat.y,
          rootWorldQuat.z,
          rootWorldQuat.w,
        );
      } else {
        rootWorldQuat.identity();
      }

      // Build desired world-space orientation per bone: yaw around WORLD_UP composed over lift around true liftAxis
      for (let k = 0; k < serpentChain.length; k++) {
        _tmpQuatA.setFromAxisAngle(WORLD_UP, sample.worldYaws[k]);
        _tmpQuatB.setFromAxisAngle(serpentFrame.liftAxis, sample.worldPitches[k]);
        desiredWorldQuats[k].copy(_tmpQuatA).multiply(_tmpQuatB).normalize();
      }

      // Convert topologically into local bone quaternions (handles midpoint branching with ZERO double-bending!)
      const mid = serpentFrame.midIdx;
      for (let k = 0; k < serpentChain.length; k++) {
        const name = serpentChain[k];
        if (!restTransforms.has(name)) continue;
        if (k === mid) {
          _tmpParentInv.copy(rootWorldQuat).invert();
        } else if (k < mid) {
          // Forward branch parent is k + 1
          _tmpParentInv.copy(desiredWorldQuats[k + 1]).invert();
        } else {
          // Backward branch parent is k - 1
          _tmpParentInv.copy(desiredWorldQuats[k - 1]).invert();
        }
        _finalQuat.copy(_tmpParentInv).multiply(desiredWorldQuats[k]).normalize();
        quatBuffers.get(name)!.push(_finalQuat.x, _finalQuat.y, _finalQuat.z, _finalQuat.w);
      }
      continue;
    }

    const pose =
      rigType === 'aquatico'
        ? sampleAquaticPose(presetId, evalU, params.amplitude, isBoto)
        : sampleQuadrupedPose(presetId, evalU, params.amplitude);

    for (const name of boneNames) {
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
  for (const name of boneNames) {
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
