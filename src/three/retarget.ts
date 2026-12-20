import * as THREE from 'three';
import { RigArchetype } from '../types';
import { RestTransformMap } from './animations';
import { ParsedUploadedGlb } from './rigEngine';

export interface RetargetedClipItem {
  id: string;
  label: string;
  sourceName: string;
  clip: THREE.AnimationClip;
  mappedBones: number;
}

export interface RetargetResult {
  clips: RetargetedClipItem[];
  sourceBoneCount: number;
  method: 'cadeia' | 'nomes';
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);

function normalizeBoneName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^(mixamorig[:_]?|armature[|_:]?|rig[|_:]?|def[-_:]?|bip\d*[-_:\s]*)/i, '')
    .replace(/[^a-z0-9]/g, '');
}

const BONE_SYNONYMS: Record<string, string[]> = {
  Root: ['root', 'hips', 'pelvis', 'cog', 'center', 'body', 'torso'],
  Spine: ['spine', 'spine1', 'spine01', 'chest', 'torso', 'upperbody', 'body'],
  Neck: ['neck', 'neck1', 'neck01', 'cervical'],
  Head: ['head', 'skull', 'cranium', 'jawroot'],
  Tail: ['tail', 'tail1', 'tail01'],
  Tail1: ['tail', 'tail1', 'tail01', 'tailbase'],
  Tail2: ['tail2', 'tail02', 'tailmid', 'tailend', 'tailtip'],
  TailFin: ['tailfin', 'caudalfin', 'tailtip', 'fluke'],
  DorsalFin: ['dorsalfin', 'dorsal'],
  FinL: ['finl', 'leftfin', 'pectorall', 'pectoralleft', 'flipperl', 'leftflipper'],
  FinR: ['finr', 'rightfin', 'pectoralr', 'pectoralright', 'flipperr', 'rightflipper'],
  WingL_Shoulder: ['winglshoulder', 'leftwing1', 'wingl1', 'leftshoulder', 'wingl', 'lwing'],
  WingL_Elbow: ['winglelbow', 'leftwing2', 'wingl2', 'leftforearm', 'leftelbow'],
  WingL_Tip: ['wingltip', 'leftwing3', 'wingl3', 'lefthand', 'leftwingtip'],
  WingR_Shoulder: ['wingrshoulder', 'rightwing1', 'wingr1', 'rightshoulder', 'wingr', 'rwing'],
  WingR_Elbow: ['wingrelbow', 'rightwing2', 'wingr2', 'rightforearm', 'rightelbow'],
  WingR_Tip: ['wingrtip', 'rightwing3', 'wingr3', 'righthand', 'rightwingtip'],
  ArmL_Shoulder: ['armlshoulder', 'leftshoulder', 'leftarm', 'leftupperarm', 'frontlegl', 'lfrontleg'],
  ArmL_Elbow: ['armlelbow', 'leftforearm', 'leftelbow', 'leftlowerarm'],
  ArmL_Hand: ['armlhand', 'lefthand', 'leftpaw', 'frontfootl'],
  ArmR_Shoulder: ['armrshoulder', 'rightshoulder', 'rightarm', 'rightupperarm', 'frontlegr', 'rfrontleg'],
  ArmR_Elbow: ['armrelbow', 'rightforearm', 'rightelbow', 'rightlowerarm'],
  ArmR_Hand: ['armrhand', 'righthand', 'rightpaw', 'frontfootr'],
  LegL_Hip: ['leglhip', 'leftupleg', 'leftthigh', 'lefthip', 'backlegl', 'hindlegl'],
  LegL_Knee: ['leglknee', 'leftleg', 'leftcalf', 'leftshin', 'leftknee'],
  LegL_Foot: ['leglfoot', 'leftfoot', 'leftpaw', 'backfootl', 'hindfootl'],
  LegR_Hip: ['legrhip', 'rightupleg', 'rightthigh', 'righthip', 'backlegr', 'hindlegr'],
  LegR_Knee: ['legrknee', 'rightleg', 'rightcalf', 'rightshin', 'rightknee'],
  LegR_Foot: ['legrfoot', 'rightfoot', 'rightpaw', 'backfootr', 'hindfootr'],
};

function prettifyClipLabel(rawName: string, index: number, fileName: string): string {
  const base = (rawName || '').trim();
  if (base && !/^animation$/i.test(base) && !/^take\s*0*1$/i.test(base)) {
    const cleaned = base
      .replace(/[_|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned.length > 26 ? `${cleaned.slice(0, 24)}…` : cleaned;
  }
  const stem = fileName.replace(/\.(glb|gltf)$/i, '').replace(/[_-]+/g, ' ').trim();
  if (!stem) return `Clipe ${index + 1}`;
  const label = index === 0 ? stem : `${stem} ${index + 1}`;
  return label.length > 26 ? `${label.slice(0, 24)}…` : label;
}

function getSerpentChainNames(restTransforms: RestTransformMap): string[] {
  const spines: { num: number; name: string }[] = [];
  restTransforms.forEach((_, name) => {
    const m = /^Spine(\d+)$/.exec(name);
    if (m) spines.push({ num: parseInt(m[1], 10), name });
  });
  spines.sort((a, b) => a.num - b.num);

  const ordered: string[] = [];
  if (restTransforms.has('Head')) ordered.push('Head');
  for (const s of spines) ordered.push(s.name);
  if (restTransforms.has('Tail1')) ordered.push('Tail1');
  if (restTransforms.has('Tail2')) ordered.push('Tail2');
  return ordered;
}

function getAnimatedNodes(
  sceneRoot: THREE.Object3D,
  clip: THREE.AnimationClip,
): THREE.Object3D[] {
  const boneSet = new Set<THREE.Object3D>();
  sceneRoot.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      boneSet.add(obj);
    }
  });
  if (boneSet.size >= 4) {
    return Array.from(boneSet);
  }

  // Fallback for GLBs whose animations target plain Object3D nodes instead of SkinnedMesh bones
  const nodeSet = new Set<THREE.Object3D>(boneSet);
  for (const track of clip.tracks) {
    const parsed = THREE.PropertyBinding.parseTrackName(track.name);
    if (!parsed.nodeName) continue;
    const found = sceneRoot.getObjectByName(parsed.nodeName);
    if (found) nodeSet.add(found);
  }
  return Array.from(nodeSet);
}

/** Finds the longest parent-child chain inside the candidate bone/node set */
function findLongestChain(candidates: THREE.Object3D[]): THREE.Object3D[] {
  const set = new Set<THREE.Object3D>(candidates);
  const childrenMap = new Map<THREE.Object3D, THREE.Object3D[]>();
  const roots: THREE.Object3D[] = [];

  for (const node of candidates) {
    childrenMap.set(node, []);
  }
  for (const node of candidates) {
    let parent = node.parent;
    while (parent && !set.has(parent)) {
      parent = parent.parent;
    }
    if (parent && set.has(parent)) {
      childrenMap.get(parent)!.push(node);
    } else {
      roots.push(node);
    }
  }

  const memo = new Map<THREE.Object3D, THREE.Object3D[]>();
  const longestFrom = (node: THREE.Object3D): THREE.Object3D[] => {
    const cached = memo.get(node);
    if (cached) return cached;
    let bestChild: THREE.Object3D[] = [];
    for (const child of childrenMap.get(node) ?? []) {
      const sub = longestFrom(child);
      if (sub.length > bestChild.length) bestChild = sub;
    }
    const res = [node, ...bestChild];
    memo.set(node, res);
    return res;
  };

  let best: THREE.Object3D[] = [];
  for (const root of roots) {
    const chain = longestFrom(root);
    if (chain.length > best.length) best = chain;
  }
  return best;
}

/** Computes cumulative normalized arc length s in [0, 1] for a list of world positions */
function computeNormalizedArcLengths(positions: THREE.Vector3[]): number[] {
  const n = positions.length;
  if (n <= 1) return [0];
  const cum: number[] = [0];
  let total = 0;
  for (let i = 1; i < n; i++) {
    total += positions[i].distanceTo(positions[i - 1]);
    cum.push(total);
  }
  if (total < 1e-5) {
    return positions.map((_, i) => i / (n - 1));
  }
  return cum.map((d) => d / total);
}

/** Samples a bone chain's orientation deltas at normalized arc length s via slerp */
function sampleChainDelta(
  deltas: THREE.Quaternion[],
  arcS: number[],
  s: number,
  out: THREE.Quaternion,
): THREE.Quaternion {
  const n = deltas.length;
  if (n === 0) return out.identity();
  if (n === 1 || s <= arcS[0]) return out.copy(deltas[0]);
  if (s >= arcS[n - 1]) return out.copy(deltas[n - 1]);

  for (let i = 0; i < n - 1; i++) {
    const s0 = arcS[i];
    const s1 = arcS[i + 1];
    if (s >= s0 && s <= s1) {
      const span = Math.max(1e-6, s1 - s0);
      const t = (s - s0) / span;
      return out.copy(deltas[i]).slerp(deltas[i + 1], t);
    }
  }
  return out.copy(deltas[n - 1]);
}

function getTargetTopology(
  targetGroup: THREE.Object3D,
  targetRestTransforms: RestTransformMap,
): {
  orderedNames: string[];
  parentOf: Map<string, string | null>;
  restWorldQuat: Map<string, THREE.Quaternion>;
  restWorldPos: Map<string, THREE.Vector3>;
} {
  const saved: { obj: THREE.Object3D; pos: THREE.Vector3; quat: THREE.Quaternion }[] = [];
  targetRestTransforms.forEach((rest, name) => {
    const obj = targetGroup.getObjectByName(name);
    if (obj) {
      saved.push({ obj, pos: obj.position.clone(), quat: obj.quaternion.clone() });
      obj.position.copy(rest.position);
      obj.quaternion.copy(rest.quaternion);
    }
  });

  const orderedNames: string[] = [];
  const parentOf = new Map<string, string | null>();
  const restWorldQuat = new Map<string, THREE.Quaternion>();
  const restWorldPos = new Map<string, THREE.Vector3>();

  try {
    targetGroup.updateMatrixWorld(true);
    targetGroup.traverse((obj) => {
      if (!targetRestTransforms.has(obj.name)) return;
      orderedNames.push(obj.name);

      let p = obj.parent;
      while (p && !targetRestTransforms.has(p.name)) {
        p = p.parent;
      }
      parentOf.set(obj.name, p ? p.name : null);
      restWorldQuat.set(obj.name, obj.getWorldQuaternion(new THREE.Quaternion()));
      restWorldPos.set(obj.name, obj.getWorldPosition(new THREE.Vector3()));
    });
  } finally {
    for (const item of saved) {
      item.obj.position.copy(item.pos);
      item.obj.quaternion.copy(item.quat);
    }
    targetGroup.updateMatrixWorld(true);
  }

  return { orderedNames, parentOf, restWorldQuat, restWorldPos };
}

function computeHorizontalAlignYaw(
  chainRestWorldPos: THREE.Vector3[],
  chainNodes: THREE.Object3D[],
): { orderedChain: THREE.Object3D[]; orderedPositions: THREE.Vector3[]; alignQuat: THREE.Quaternion } {
  const n = chainNodes.length;
  if (n < 2) {
    return {
      orderedChain: [...chainNodes],
      orderedPositions: chainRestWorldPos.map((p) => p.clone()),
      alignQuat: new THREE.Quaternion(),
    };
  }

  const firstName = normalizeBoneName(chainNodes[0].name);
  const lastName = normalizeBoneName(chainNodes[n - 1].name);
  const firstPos = chainRestWorldPos[0];
  const lastPos = chainRestWorldPos[n - 1];

  // Decide which end is the head: explicit name hint first, then higher Y, then larger Z
  let reverse = false;
  if (lastName.includes('head') && !firstName.includes('head')) {
    reverse = true;
  } else if (firstName.includes('tail') && !lastName.includes('tail')) {
    reverse = true;
  } else if (!firstName.includes('head') && !lastName.includes('tail')) {
    if (lastPos.y > firstPos.y + 0.08) {
      reverse = true;
    } else if (Math.abs(lastPos.y - firstPos.y) <= 0.08 && lastPos.z > firstPos.z) {
      reverse = true;
    }
  }

  const orderedChain = reverse ? [...chainNodes].reverse() : [...chainNodes];
  const orderedPositions = (reverse ? [...chainRestWorldPos].reverse() : [...chainRestWorldPos]).map(
    (p) => p.clone(),
  );

  // Align horizontal direction (tail -> head) onto +Z so yaw/pitch transfer faithfully
  const heading = new THREE.Vector3().subVectors(
    orderedPositions[0],
    orderedPositions[orderedPositions.length - 1],
  );
  heading.y = 0;
  const alignQuat = new THREE.Quaternion();
  if (heading.lengthSq() > 1e-4) {
    heading.normalize();
    const yaw = Math.atan2(heading.x, heading.z);
    alignQuat.setFromAxisAngle(WORLD_UP, -yaw);
  }

  return { orderedChain, orderedPositions, alignQuat };
}

function matchBoneByName(
  targetName: string,
  refNodes: THREE.Object3D[],
): THREE.Object3D | null {
  const exact = refNodes.find((n) => n.name === targetName);
  if (exact) return exact;

  const targetNorm = normalizeBoneName(targetName);
  const byNorm = refNodes.find((n) => normalizeBoneName(n.name) === targetNorm);
  if (byNorm) return byNorm;

  const candidates = BONE_SYNONYMS[targetName];
  if (candidates) {
    for (const token of candidates) {
      const hit = refNodes.find((n) => normalizeBoneName(n.name) === token);
      if (hit) return hit;
    }
    for (const token of candidates) {
      if (token.length < 4) continue;
      const hit = refNodes.find((n) => normalizeBoneName(n.name).includes(token));
      if (hit) return hit;
    }
  }
  return null;
}

/**
 * Retargets all AnimationClips from a reference GLB onto the currently active rigged model.
 * Uses world-space orientation deltas reconstructed in topological order so:
 * - snakes with different bone counts/names transfer smoothly by normalized arc length (s in [0, 1])
 * - our midpoint-branching serpent hierarchy never double-bends or flips the front half
 * - animals with matching bone names (exact or normalized) transfer directly
 */
export function retargetReferenceGlbClips(
  parsedRef: ParsedUploadedGlb,
  targetGroup: THREE.Object3D,
  targetRestTransforms: RestTransformMap,
  targetRigType: RigArchetype,
): RetargetResult {
  if (!parsedRef.nativeClips || parsedRef.nativeClips.length === 0) {
    throw new Error('Este arquivo GLB não contém animações embutidas para importar.');
  }

  const topology = getTargetTopology(targetGroup, targetRestTransforms);
  if (topology.orderedNames.length === 0) {
    throw new Error('O modelo atual não possui esqueleto pronto para receber animações.');
  }

  const serpentChainNames =
    targetRigType === 'serpente' ? getSerpentChainNames(targetRestTransforms) : [];
  const serpentArcPositions = serpentChainNames.map(
    (name) => topology.restWorldPos.get(name) ?? new THREE.Vector3(),
  );
  const serpentTargetArcS = computeNormalizedArcLengths(serpentArcPositions);
  const serpentTargetSMap = new Map<string, number>();
  serpentChainNames.forEach((name, idx) => {
    serpentTargetSMap.set(name, serpentTargetArcS[idx]);
  });

  // Approximate target span for scaling root vertical bob cleanly
  const targetBox = new THREE.Box3();
  topology.restWorldPos.forEach((p) => targetBox.expandByPoint(p));
  const targetSpan = Math.max(0.5, targetBox.getSize(new THREE.Vector3()).length());

  const clips: RetargetedClipItem[] = [];
  let maxSourceBones = 0;
  let lastMethod: 'cadeia' | 'nomes' = targetRigType === 'serpente' ? 'cadeia' : 'nomes';

  // Work directly on parsedRef.rawScene, restoring rest pose before/after each clip
  const refRoot = parsedRef.rawScene;
  const savedAllTransforms: { obj: THREE.Object3D; pos: THREE.Vector3; quat: THREE.Quaternion; scale: THREE.Vector3 }[] = [];
  refRoot.traverse((obj) => {
    savedAllTransforms.push({
      obj,
      pos: obj.position.clone(),
      quat: obj.quaternion.clone(),
      scale: obj.scale.clone(),
    });
  });

  const restoreRefRoot = () => {
    for (const item of savedAllTransforms) {
      item.obj.position.copy(item.pos);
      item.obj.quaternion.copy(item.quat);
      item.obj.scale.copy(item.scale);
    }
    refRoot.updateMatrixWorld(true);
  };

  const mixer = new THREE.AnimationMixer(refRoot);
  const invAlign = new THREE.Quaternion();
  const tmpWorldQ = new THREE.Quaternion();
  const tmpDelta = new THREE.Quaternion();
  const tmpInvRest = new THREE.Quaternion();
  const tmpParentInv = new THREE.Quaternion();
  const tmpLocalQ = new THREE.Quaternion();
  const tmpPos = new THREE.Vector3();
  const tmpVec = new THREE.Vector3();

  try {
    parsedRef.nativeClips.forEach((refClip, clipIndex) => {
      restoreRefRoot();
      const duration = Math.max(0.1, refClip.duration || 1.0);
      const candidates = getAnimatedNodes(refRoot, refClip);
      if (candidates.length > maxSourceBones) maxSourceBones = candidates.length;

      // Record rest world quaternions & positions for candidate nodes
      const refRestWorldQ = new Map<THREE.Object3D, THREE.Quaternion>();
      const refRestWorldP = new Map<THREE.Object3D, THREE.Vector3>();
      for (const node of candidates) {
        refRestWorldQ.set(node, node.getWorldQuaternion(new THREE.Quaternion()));
        refRestWorldP.set(node, node.getWorldPosition(new THREE.Vector3()));
      }

      // Compute name matching table first
      const nameMatch = new Map<string, THREE.Object3D>();
      for (const targetName of topology.orderedNames) {
        if (targetName === 'Root' && targetRigType === 'serpente') continue;
        const matched = matchBoneByName(targetName, candidates);
        if (matched) nameMatch.set(targetName, matched);
      }

      const longestChain = findLongestChain(candidates);
      const useChainMode =
        (targetRigType === 'serpente' && serpentChainNames.length >= 4 && longestChain.length >= 4) ||
        (nameMatch.size < 3 && longestChain.length >= 4 && serpentChainNames.length >= 4);

      if (!useChainMode && nameMatch.size === 0 && longestChain.length < 2) {
        return;
      }

      lastMethod = useChainMode ? 'cadeia' : 'nomes';

      let orderedChain: THREE.Object3D[] = [];
      let chainArcS: number[] = [];
      let alignQuat = new THREE.Quaternion();
      let refSpan = 1;
      let refMidNode: THREE.Object3D | null = null;

      if (useChainMode) {
        const rawPositions = longestChain.map(
          (node) => refRestWorldP.get(node) ?? new THREE.Vector3(),
        );
        const aligned = computeHorizontalAlignYaw(rawPositions, longestChain);
        orderedChain = aligned.orderedChain;
        chainArcS = computeNormalizedArcLengths(aligned.orderedPositions);
        alignQuat = aligned.alignQuat;
        invAlign.copy(alignQuat).invert();
        refMidNode = orderedChain[Math.floor(orderedChain.length / 2)];

        const refBox = new THREE.Box3();
        aligned.orderedPositions.forEach((p) => refBox.expandByPoint(p));
        refSpan = Math.max(0.15, refBox.getSize(new THREE.Vector3()).length());
      } else {
        // Compute reference root offset anchor
        refMidNode = nameMatch.get('Root') ?? nameMatch.get('Spine') ?? candidates[0] ?? null;
        const refBox = new THREE.Box3();
        refRestWorldP.forEach((p) => refBox.expandByPoint(p));
        refSpan = Math.max(0.15, refBox.getSize(new THREE.Vector3()).length());
        alignQuat.identity();
        invAlign.identity();
      }

      const sampleRate = 24;
      const sampleCount = Math.max(24, Math.min(96, Math.round(duration * sampleRate) + 1));
      const times = new Float32Array(sampleCount);

      const quatBuffers = new Map<string, Float32Array>();
      for (const name of topology.orderedNames) {
        quatBuffers.set(name, new Float32Array(sampleCount * 4));
      }
      const hasRoot = topology.orderedNames.includes('Root');
      const rootPosOffsets: THREE.Vector3[] = [];
      const scaleRatio = THREE.MathUtils.clamp(targetSpan / refSpan, 0.15, 2.5);

      const action = mixer.clipAction(refClip);
      action.reset();
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.enabled = true;
      action.setEffectiveWeight(1);
      action.play();

      const chainDeltas: THREE.Quaternion[] = orderedChain.map(() => new THREE.Quaternion());
      const desiredWorldQ = new Map<string, THREE.Quaternion>();
      for (const name of topology.orderedNames) {
        desiredWorldQ.set(name, new THREE.Quaternion());
      }

      // Compute aligned world delta for a reference node: align * (curWorld * restWorld^-1) * align^-1
      const writeAlignedDelta = (node: THREE.Object3D, out: THREE.Quaternion) => {
        node.getWorldQuaternion(tmpWorldQ);
        tmpInvRest.copy(refRestWorldQ.get(node)!).invert();
        tmpDelta.copy(tmpWorldQ).multiply(tmpInvRest);
        out.copy(alignQuat).multiply(tmpDelta).multiply(invAlign).normalize();
      };

      for (let i = 0; i < sampleCount; i++) {
        const frac = sampleCount === 1 ? 0 : i / (sampleCount - 1);
        const t = frac * duration;
        times[i] = t;

        mixer.setTime(t);
        refRoot.updateMatrixWorld(true);

        if (useChainMode) {
          for (let c = 0; c < orderedChain.length; c++) {
            writeAlignedDelta(orderedChain[c], chainDeltas[c]);
          }
        }

        // First compute desired world orientations in topological order (parents before children)
        for (const name of topology.orderedNames) {
          const restW = topology.restWorldQuat.get(name)!;
          const outW = desiredWorldQ.get(name)!;
          const parentName = topology.parentOf.get(name) ?? null;

          if (useChainMode) {
            if (name === 'Root') {
              // Keep Root orientation anchored to the midpoint bone's gentle world rotation
              sampleChainDelta(chainDeltas, chainArcS, 0.5, tmpDelta);
              outW.copy(tmpDelta).multiply(restW).normalize();
            } else if (serpentTargetSMap.has(name)) {
              const s = serpentTargetSMap.get(name)!;
              sampleChainDelta(chainDeltas, chainArcS, s, tmpDelta);
              outW.copy(tmpDelta).multiply(restW).normalize();
            } else if (parentName) {
              const restLocal = targetRestTransforms.get(name)!.quaternion;
              outW.copy(desiredWorldQ.get(parentName)!).multiply(restLocal).normalize();
            } else {
              outW.copy(restW);
            }
          } else {
            const matched = nameMatch.get(name);
            if (matched) {
              writeAlignedDelta(matched, tmpDelta);
              outW.copy(tmpDelta).multiply(restW).normalize();
            } else if (parentName) {
              const restLocal = targetRestTransforms.get(name)!.quaternion;
              outW.copy(desiredWorldQ.get(parentName)!).multiply(restLocal).normalize();
            } else {
              outW.copy(restW);
            }
          }

          // Convert desired world orientation back into local parent space
          if (parentName) {
            tmpParentInv.copy(desiredWorldQ.get(parentName)!).invert();
            tmpLocalQ.copy(tmpParentInv).multiply(outW).normalize();
          } else {
            tmpLocalQ.copy(outW).normalize();
          }

          const buf = quatBuffers.get(name)!;
          const off = i * 4;
          // Ensure continuous quaternion hemisphere to prevent slerp flips
          if (i > 0) {
            const prevDot =
              buf[off - 4] * tmpLocalQ.x +
              buf[off - 3] * tmpLocalQ.y +
              buf[off - 2] * tmpLocalQ.z +
              buf[off - 1] * tmpLocalQ.w;
            if (prevDot < 0) {
              tmpLocalQ.x = -tmpLocalQ.x;
              tmpLocalQ.y = -tmpLocalQ.y;
              tmpLocalQ.z = -tmpLocalQ.z;
              tmpLocalQ.w = -tmpLocalQ.w;
            }
          }
          buf[off] = tmpLocalQ.x;
          buf[off + 1] = tmpLocalQ.y;
          buf[off + 2] = tmpLocalQ.z;
          buf[off + 3] = tmpLocalQ.w;
        }

        // Capture root offset (detrended later so animal stays centered on stage)
        if (hasRoot && refMidNode) {
          refMidNode.getWorldPosition(tmpPos);
          tmpVec.subVectors(tmpPos, refRestWorldP.get(refMidNode)!).applyQuaternion(alignQuat);
          tmpVec.multiplyScalar(scaleRatio);
          rootPosOffsets.push(tmpVec.clone());
        }
      }

      mixer.stopAllAction();
      action.stop();

      const tracks: THREE.KeyframeTrack[] = [];
      let mappedBones = 0;

      for (const name of topology.orderedNames) {
        const isMapped = useChainMode
          ? serpentTargetSMap.has(name) || name === 'Root'
          : nameMatch.has(name);
        if (isMapped) mappedBones++;
        tracks.push(
          new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, quatBuffers.get(name)!),
        );
      }

      if (hasRoot && rootPosOffsets.length === sampleCount) {
        const rootRestPos = targetRestTransforms.get('Root')!.position;
        const startOff = rootPosOffsets[0];
        const endOff = rootPosOffsets[sampleCount - 1];
        const maxRange = targetSpan * 0.65;
        const posBuf = new Float32Array(sampleCount * 3);

        for (let i = 0; i < sampleCount; i++) {
          const frac = sampleCount === 1 ? 0 : i / (sampleCount - 1);
          // Subtract linear horizontal drift so imported walk/slither cycles loop in place
          const driftX = THREE.MathUtils.lerp(startOff.x, endOff.x, frac);
          const driftZ = THREE.MathUtils.lerp(startOff.z, endOff.z, frac);
          const dx = THREE.MathUtils.clamp(rootPosOffsets[i].x - driftX, -maxRange, maxRange);
          const dy = THREE.MathUtils.clamp(rootPosOffsets[i].y, -maxRange * 0.6, maxRange * 0.8);
          const dz = THREE.MathUtils.clamp(rootPosOffsets[i].z - driftZ, -maxRange, maxRange);

          posBuf[i * 3] = rootRestPos.x + dx;
          posBuf[i * 3 + 1] = rootRestPos.y + dy;
          posBuf[i * 3 + 2] = rootRestPos.z + dz;
        }
        tracks.push(new THREE.VectorKeyframeTrack('Root.position', times, posBuf));
      }

      const label = prettifyClipLabel(refClip.name, clipIndex, parsedRef.fileName);
      const safeClipName = `Ref_${label.replace(/[^a-zA-Z0-9_-]+/g, '_')}_${clipIndex + 1}`;
      const bakedClip = new THREE.AnimationClip(safeClipName, duration, tracks);

      clips.push({
        id: `imp_${Date.now()}_${clipIndex}`,
        label,
        sourceName: parsedRef.fileName,
        clip: bakedClip,
        mappedBones,
      });
    });
  } finally {
    mixer.stopAllAction();
    mixer.uncacheRoot(refRoot);
    restoreRefRoot();
  }

  if (clips.length === 0) {
    throw new Error(
      'Não encontramos ossos ou movimentos compatíveis neste GLB de referência.',
    );
  }

  return {
    clips,
    sourceBoneCount: maxSourceBones,
    method: lastMethod,
  };
}
