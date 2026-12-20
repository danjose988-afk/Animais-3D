import * as THREE from 'three';
import { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import {
  clampSerpentSegments,
  CustomJointPositions,
  getSerpentJointOrder,
  JointName,
  RigArchetype,
  RigConfig,
  SpeciesId,
} from '../types';
import { RestTransformMap } from './animations';

export interface ParsedUploadedGlb {
  fileName: string;
  fileSizeBytes: number;
  rawScene: THREE.Group;
  nativeClips: THREE.AnimationClip[];
  hasNativeSkeleton: boolean;
}

export interface AutoRiggedModelResult {
  group: THREE.Group;
  bones: THREE.Bone[];
  boneWorldPositions: Partial<Record<JointName, [number, number, number]>>;
  restTransforms: RestTransformMap;
  stats: {
    meshes: number;
    vertices: number;
    triangles: number;
    bonesCount: number;
  };
  dispose: () => void;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const denom = edge1 - edge0;
  if (Math.abs(denom) < 1e-6) return x >= edge0 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / denom));
  return t * t * (3 - 2 * t);
}

/** Parses an uploaded .glb or .gltf File into a reusable raw GLTF snapshot */
export async function parseGlbFile(file: File): Promise<ParsedUploadedGlb> {
  const arrayBuffer = await file.arrayBuffer();
  const loader = new GLTFLoader();
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('/draco/gltf/');
  loader.setDRACOLoader(dracoLoader);

  let gltf: GLTF;
  try {
    gltf = await new Promise<GLTF>((resolve, reject) => {
      loader.parse(
        arrayBuffer,
        '',
        (result) => resolve(result),
        (error) => reject(error),
      );
    });
  } finally {
    dracoLoader.dispose();
  }

  let hasNativeSkeleton = false;
  gltf.scene.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      hasNativeSkeleton = true;
    }
  });

  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    rawScene: gltf.scene,
    nativeClips: gltf.animations ?? [],
    hasNativeSkeleton,
  };
}

function buildOrientationQuaternion(config: RigConfig): THREE.Quaternion {
  const q = new THREE.Quaternion();
  const upAxis = new THREE.Vector3(0, 1, 0);

  const coarse = new THREE.Quaternion();
  if (config.forwardAxis === '-z') {
    coarse.setFromAxisAngle(upAxis, Math.PI);
  } else if (config.forwardAxis === '+x') {
    coarse.setFromAxisAngle(upAxis, -Math.PI / 2);
  } else if (config.forwardAxis === '-x') {
    coarse.setFromAxisAngle(upAxis, Math.PI / 2);
  }
  q.multiply(coarse);

  if (config.flipUp) {
    const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    q.premultiply(flip);
  }

  const fineEuler = new THREE.Euler(
    THREE.MathUtils.degToRad(config.pitchDeg),
    THREE.MathUtils.degToRad(config.yawDeg),
    THREE.MathUtils.degToRad(config.rollDeg),
    'YXZ',
  );
  const fine = new THREE.Quaternion().setFromEuler(fineEuler);
  q.premultiply(fine);

  return q;
}

function dotAlong(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  dx: number,
  dy: number,
  dz: number,
): number {
  return (px - ax) * dx + (py - ay) * dy + (pz - az) * dz;
}

function safeDir(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  fx: number,
  fy: number,
  fz: number,
): [number, number, number] {
  const vx = bx - ax;
  const vy = by - ay;
  const vz = bz - az;
  const len = Math.hypot(vx, vy, vz);
  if (len < 1e-4) return [fx, fy, fz];
  return [vx / len, vy / len, vz / len];
}

/** Squared distance from point P to 3D line segment A-B (used for amphibian limb skinning!) */
function distSqToSegment(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-6) {
    const dx = px - ax;
    const dy = py - ay;
    const dz = pz - az;
    return dx * dx + dy * dy + dz * dz;
  }
  const t = Math.max(
    0,
    Math.min(1, ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq),
  );
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  return dx * dx + dy * dy + dz * dz;
}

function makeRel(child: [number, number, number], parent: [number, number, number]) {
  return new THREE.Vector3(child[0] - parent[0], child[1] - parent[1], child[2] - parent[2]);
}

function extractNormalizedMeshes(
  parsed: ParsedUploadedGlb,
  config: RigConfig,
  targetExtent: number,
  useMaxAxis: boolean,
) {
  const tempRoot = new THREE.Group();
  const clonedRaw = parsed.rawScene.clone(true);
  const orientQuat = buildOrientationQuaternion(config);
  clonedRaw.quaternion.premultiply(orientQuat);
  tempRoot.add(clonedRaw);
  tempRoot.updateMatrixWorld(true);

  const rawBox = new THREE.Box3();
  const rawTmpV = new THREE.Vector3();
  clonedRaw.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const pos = mesh.geometry?.attributes?.position as THREE.BufferAttribute | undefined;
    if (!pos || pos.count === 0) return;
    // Compute bounds from actual vertex positions so SkinnedMesh skeletons /
    // empty armature nodes never shift the model away from the studio origin.
    for (let i = 0; i < pos.count; i++) {
      rawTmpV.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      rawBox.expandByPoint(rawTmpV);
    }
  });
  if (rawBox.isEmpty()) {
    rawBox.setFromObject(tempRoot);
  }
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const rawSize = rawBox.getSize(new THREE.Vector3());

  const spanRef = useMaxAxis
    ? Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001)
    : Math.max(rawSize.x, rawSize.z * 0.55, 0.001);
  const scale = targetExtent / spanRef;

  const normMatrix = new THREE.Matrix4();
  const tMat = new THREE.Matrix4().makeTranslation(-rawCenter.x, -rawCenter.y, -rawCenter.z);
  const sMat = new THREE.Matrix4().makeScale(scale, scale, scale);
  normMatrix.multiplyMatrices(sMat, tMat);

  const sourceMeshes: {
    geometry: THREE.BufferGeometry;
    material: THREE.Material | THREE.Material[];
    name: string;
  }[] = [];

  clonedRaw.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const srcGeo = mesh.geometry;
    if (!srcGeo || !srcGeo.attributes.position) return;

    const geo = srcGeo.clone();
    const fullMat = new THREE.Matrix4().multiplyMatrices(normMatrix, mesh.matrixWorld);
    geo.applyMatrix4(fullMat);
    geo.computeVertexNormals();

    sourceMeshes.push({
      geometry: geo,
      material: mesh.material,
      name: mesh.name || 'Malha_Animal',
    });
  });

  const normBox = new THREE.Box3();
  const tmpV = new THREE.Vector3();
  for (const sm of sourceMeshes) {
    const pos = sm.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      tmpV.fromBufferAttribute(pos, i);
      normBox.expandByPoint(tmpV);
    }
  }

  return { sourceMeshes, normBox };
}

/**
 * Converts a static GLB scene into a real rigged THREE.SkinnedMesh hierarchy
 * supporting both 'ave' (11-bone avian) and 'anfibio' (16-bone tetrapod) rigs.
 */
export function buildAutoRiggedModel(
  parsed: ParsedUploadedGlb,
  config: RigConfig,
  customJoints?: CustomJointPositions | null,
  species: SpeciesId = 'ave',
  rigType?: RigArchetype,
): AutoRiggedModelResult {
  const effectiveRig: RigArchetype =
    rigType ??
    (species === 'anfibio'
      ? 'anfibio'
      : species === 'mamifero'
        ? 'quadrupede'
        : species === 'reptil'
          ? 'quadrupede'
          : species === 'peixe'
            ? 'aquatico'
            : 'ave');

  if (effectiveRig === 'anfibio') {
    return buildAmphibianAutoRig(parsed, config, customJoints);
  }
  if (effectiveRig === 'quadrupede') {
    return buildQuadrupedAutoRig(parsed, config, customJoints);
  }
  if (effectiveRig === 'serpente') {
    return buildSerpentAutoRig(parsed, config, customJoints);
  }
  if (effectiveRig === 'aquatico') {
    return buildAquaticAutoRig(parsed, config, customJoints);
  }
  return buildBirdAutoRig(parsed, config, customJoints);
}

/** Shared closest-3D-segment inverse-distance skinner used by quadruped, serpent & aquatic rigs */
function bindClosestSegments(
  sourceMeshes: { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; name: string }[],
  segments: { idx: number; a: [number, number, number]; b: [number, number, number]; weightBias: number }[],
  skeleton: THREE.Skeleton,
  group: THREE.Group,
  blendWidth: number,
) {
  const sharpness = Math.max(2.2, 6.2 - blendWidth * 20);
  const disposedGeos: THREE.BufferGeometry[] = [];
  let totalVertices = 0;
  let totalTriangles = 0;

  for (const sm of sourceMeshes) {
    const geo = sm.geometry;
    disposedGeos.push(geo);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const count = pos.count;
    totalVertices += count;
    totalTriangles += geo.index ? geo.index.count / 3 : count / 3;

    const skinIndices = new Uint16Array(count * 4);
    const skinWeights = new Float32Array(count * 4);

    for (let i = 0; i < count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);

      const scored: [number, number][] = [];
      for (let s = 0; s < segments.length; s++) {
        const seg = segments[s];
        const dSq = distSqToSegment(x, y, z, seg.a[0], seg.a[1], seg.a[2], seg.b[0], seg.b[1], seg.b[2]);
        const w = 1 / Math.pow(dSq * seg.weightBias + 0.008, sharpness * 0.5);
        scored.push([seg.idx, w]);
      }

      scored.sort((a, b) => b[1] - a[1]);
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += scored[k][1];

      for (let k = 0; k < 4; k++) {
        skinIndices[i * 4 + k] = scored[k][0];
        skinWeights[i * 4 + k] = scored[k][1] / sum;
      }
    }

    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

    const mat = sm.material;
    const matList = Array.isArray(mat) ? mat : [mat];
    for (const m of matList) {
      if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        (m as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
      }
    }

    const skinned = new THREE.SkinnedMesh(geo, mat);
    skinned.name = sm.name;
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.frustumCulled = false;
    skinned.bind(skeleton);
    group.add(skinned);
  }

  return {
    meshes: sourceMeshes.length,
    vertices: totalVertices,
    triangles: Math.round(totalTriangles),
    dispose: () => {
      for (const g of disposedGeos) g.dispose();
    },
  };
}

function buildQuadrupedAutoRig(
  parsed: ParsedUploadedGlb,
  config: RigConfig,
  customJoints?: CustomJointPositions | null,
): AutoRiggedModelResult {
  const { sourceMeshes, normBox } = extractNormalizedMeshes(parsed, config, 3.2, true);
  const normSize = normBox.getSize(new THREE.Vector3());
  const normCenter = normBox.getCenter(new THREE.Vector3());
  const halfW = Math.max(normSize.x * 0.5, 0.35);
  const heightY = Math.max(normSize.y, 0.35);
  const depthZ = Math.max(normSize.z, 0.35);

  const floorOffsetY = -1.6 - normBox.min.y;
  const cy = normCenter.y;
  const cz = normCenter.z;

  const defaults: Record<string, [number, number, number]> = {
    Root: [0, cy, cz],
    Spine: [0, cy, cz],
    Neck: [0, cy + heightY * 0.1, cz + depthZ * 0.24],
    Head: [0, cy + heightY * 0.2, cz + depthZ * 0.42],
    Tail: [0, cy + heightY * 0.04, cz - depthZ * 0.36],
    ArmL_Shoulder: [halfW * 0.48, cy - heightY * 0.08, cz + depthZ * 0.22],
    ArmL_Elbow: [halfW * 0.52, normBox.min.y + heightY * 0.28, cz + depthZ * 0.24],
    ArmL_Hand: [halfW * 0.52, normBox.min.y + 0.06, cz + depthZ * 0.26],
    ArmR_Shoulder: [-halfW * 0.48, cy - heightY * 0.08, cz + depthZ * 0.22],
    ArmR_Elbow: [-halfW * 0.52, normBox.min.y + heightY * 0.28, cz + depthZ * 0.24],
    ArmR_Hand: [-halfW * 0.52, normBox.min.y + 0.06, cz + depthZ * 0.26],
    LegL_Hip: [halfW * 0.48, cy - heightY * 0.08, cz - depthZ * 0.22],
    LegL_Knee: [halfW * 0.52, normBox.min.y + heightY * 0.28, cz - depthZ * 0.24],
    LegL_Foot: [halfW * 0.52, normBox.min.y + 0.06, cz - depthZ * 0.22],
    LegR_Hip: [-halfW * 0.48, cy - heightY * 0.08, cz - depthZ * 0.22],
    LegR_Knee: [-halfW * 0.52, normBox.min.y + heightY * 0.28, cz - depthZ * 0.24],
    LegR_Foot: [-halfW * 0.52, normBox.min.y + 0.06, cz - depthZ * 0.22],
  };

  const getP = (n: JointName): [number, number, number] => customJoints?.[n] ?? defaults[n];
  const wp: Partial<Record<JointName, [number, number, number]>> = {
    Spine: getP('Spine'),
    Neck: getP('Neck'),
    Head: getP('Head'),
    Tail: getP('Tail'),
    ArmL_Shoulder: getP('ArmL_Shoulder'),
    ArmL_Elbow: getP('ArmL_Elbow'),
    ArmL_Hand: getP('ArmL_Hand'),
    ArmR_Shoulder: getP('ArmR_Shoulder'),
    ArmR_Elbow: getP('ArmR_Elbow'),
    ArmR_Hand: getP('ArmR_Hand'),
    LegL_Hip: getP('LegL_Hip'),
    LegL_Knee: getP('LegL_Knee'),
    LegL_Foot: getP('LegL_Foot'),
    LegR_Hip: getP('LegR_Hip'),
    LegR_Knee: getP('LegR_Knee'),
    LegR_Foot: getP('LegR_Foot'),
  };
  wp.Root = customJoints?.Spine ?? customJoints?.Root ?? wp.Spine!;

  const mkBone = (name: JointName, parent?: THREE.Bone, pPos?: [number, number, number]) => {
    const b = new THREE.Bone();
    b.name = name;
    if (parent && pPos) {
      b.position.copy(makeRel(wp[name]!, pPos));
      parent.add(b);
    } else {
      b.position.set(wp[name]![0], wp[name]![1], wp[name]![2]);
    }
    return b;
  };

  const Root = mkBone('Root');
  const Spine = mkBone('Spine', Root, wp.Root!);
  const Neck = mkBone('Neck', Spine, wp.Spine!);
  const Head = mkBone('Head', Neck, wp.Neck!);
  const Tail = mkBone('Tail', Spine, wp.Spine!);
  const ArmL_Shoulder = mkBone('ArmL_Shoulder', Spine, wp.Spine!);
  const ArmL_Elbow = mkBone('ArmL_Elbow', ArmL_Shoulder, wp.ArmL_Shoulder!);
  const ArmL_Hand = mkBone('ArmL_Hand', ArmL_Elbow, wp.ArmL_Elbow!);
  const ArmR_Shoulder = mkBone('ArmR_Shoulder', Spine, wp.Spine!);
  const ArmR_Elbow = mkBone('ArmR_Elbow', ArmR_Shoulder, wp.ArmR_Shoulder!);
  const ArmR_Hand = mkBone('ArmR_Hand', ArmR_Elbow, wp.ArmR_Elbow!);
  const LegL_Hip = mkBone('LegL_Hip', Spine, wp.Spine!);
  const LegL_Knee = mkBone('LegL_Knee', LegL_Hip, wp.LegL_Hip!);
  const LegL_Foot = mkBone('LegL_Foot', LegL_Knee, wp.LegL_Knee!);
  const LegR_Hip = mkBone('LegR_Hip', Spine, wp.Spine!);
  const LegR_Knee = mkBone('LegR_Knee', LegR_Hip, wp.LegR_Hip!);
  const LegR_Foot = mkBone('LegR_Foot', LegR_Knee, wp.LegR_Knee!);

  const boneList = [
    Root, Spine, Neck, Head, Tail,
    ArmL_Shoulder, ArmL_Elbow, ArmL_Hand,
    ArmR_Shoulder, ArmR_Elbow, ArmR_Hand,
    LegL_Hip, LegL_Knee, LegL_Foot,
    LegR_Hip, LegR_Knee, LegR_Foot,
  ];
  const restTransforms: RestTransformMap = new Map();
  for (const b of boneList) {
    restTransforms.set(b.name, { position: b.position.clone(), quaternion: b.quaternion.clone() });
  }

  const group = new THREE.Group();
  group.name = 'Quadrupede_AutoRig';
  group.position.y = floorOffsetY;
  group.add(Root);
  group.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(boneList);
  const segments = [
    { idx: 1, a: wp.Spine!, b: wp.Neck!, weightBias: 0.72 },
    { idx: 2, a: wp.Neck!, b: wp.Head!, weightBias: 0.9 },
    { idx: 3, a: wp.Head!, b: [wp.Head![0], wp.Head![1], wp.Head![2] + depthZ * 0.22] as [number, number, number], weightBias: 0.92 },
    { idx: 4, a: wp.Tail!, b: [wp.Tail![0], wp.Tail![1], wp.Tail![2] - depthZ * 0.28] as [number, number, number], weightBias: 0.95 },
    { idx: 5, a: wp.ArmL_Shoulder!, b: wp.ArmL_Elbow!, weightBias: 1.0 },
    { idx: 6, a: wp.ArmL_Elbow!, b: wp.ArmL_Hand!, weightBias: 1.0 },
    { idx: 7, a: wp.ArmL_Hand!, b: [wp.ArmL_Hand![0], wp.ArmL_Hand![1], wp.ArmL_Hand![2] + 0.14] as [number, number, number], weightBias: 1.0 },
    { idx: 8, a: wp.ArmR_Shoulder!, b: wp.ArmR_Elbow!, weightBias: 1.0 },
    { idx: 9, a: wp.ArmR_Elbow!, b: wp.ArmR_Hand!, weightBias: 1.0 },
    { idx: 10, a: wp.ArmR_Hand!, b: [wp.ArmR_Hand![0], wp.ArmR_Hand![1], wp.ArmR_Hand![2] + 0.14] as [number, number, number], weightBias: 1.0 },
    { idx: 11, a: wp.LegL_Hip!, b: wp.LegL_Knee!, weightBias: 1.0 },
    { idx: 12, a: wp.LegL_Knee!, b: wp.LegL_Foot!, weightBias: 1.0 },
    { idx: 13, a: wp.LegL_Foot!, b: [wp.LegL_Foot![0], wp.LegL_Foot![1], wp.LegL_Foot![2] + 0.14] as [number, number, number], weightBias: 1.0 },
    { idx: 14, a: wp.LegR_Hip!, b: wp.LegR_Knee!, weightBias: 1.0 },
    { idx: 15, a: wp.LegR_Knee!, b: wp.LegR_Foot!, weightBias: 1.0 },
    { idx: 16, a: wp.LegR_Foot!, b: [wp.LegR_Foot![0], wp.LegR_Foot![1], wp.LegR_Foot![2] + 0.14] as [number, number, number], weightBias: 1.0 },
  ];

  const skinStats = bindClosestSegments(sourceMeshes, segments, skeleton, group, config.blendWidth);
  return {
    group,
    bones: boneList,
    boneWorldPositions: wp,
    restTransforms,
    stats: {
      meshes: skinStats.meshes,
      vertices: skinStats.vertices,
      triangles: skinStats.triangles,
      bonesCount: boneList.length,
    },
    dispose: skinStats.dispose,
  };
}

/** Resamples a 3D polyline evenly by arc length to exactly `targetCount` points */
export function resamplePolyline3D(
  points: [number, number, number][],
  targetCount: number,
): [number, number, number][] {
  if (points.length === 0) return [];
  if (targetCount <= 1 || points.length === 1) return [points[0]];

  const cumLen: number[] = [0];
  let totalLen = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i][0] - points[i - 1][0];
    const dy = points[i][1] - points[i - 1][1];
    const dz = points[i][2] - points[i - 1][2];
    totalLen += Math.hypot(dx, dy, dz);
    cumLen.push(totalLen);
  }
  if (totalLen < 1e-4) {
    return Array.from({ length: targetCount }, () => [...points[0]] as [number, number, number]);
  }

  const out: [number, number, number][] = [];
  let segIdx = 0;
  for (let k = 0; k < targetCount; k++) {
    const targetDist = (k / (targetCount - 1)) * totalLen;
    while (segIdx < cumLen.length - 2 && cumLen[segIdx + 1] < targetDist) {
      segIdx++;
    }
    const d0 = cumLen[segIdx];
    const d1 = cumLen[segIdx + 1];
    const t = d1 > d0 + 1e-6 ? (targetDist - d0) / (d1 - d0) : 0;
    const a = points[segIdx];
    const b = points[segIdx + 1];
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
  }
  return out;
}

/** Resamples existing serpent custom joints cleanly when adding/removing points */
export function resampleSerpentCustomJoints(
  existing: CustomJointPositions | null,
  fromCount: number,
  toCount: number,
): CustomJointPositions | null {
  if (!existing) return null;
  const fromOrder = getSerpentJointOrder(fromCount);
  const pts: [number, number, number][] = [];
  for (const name of fromOrder) {
    const p = existing[name];
    if (p) pts.push([p[0], p[1], p[2]]);
  }
  if (pts.length < 2) return null;
  const nextOrder = getSerpentJointOrder(toCount);
  const resampled = resamplePolyline3D(pts, nextOrder.length);
  const out: CustomJointPositions = {};
  for (let i = 0; i < nextOrder.length; i++) {
    out[nextOrder[i]] = resampled[i];
  }
  const midIdx = Math.floor(nextOrder.length / 2);
  out.Root = [...resampled[midIdx]];
  return out;
}

/** Estimates a medial centerline for either straight, S-curved, or coiled snakes */
function estimateSerpentCenterline(
  sourceMeshes: { geometry: THREE.BufferGeometry }[],
  normBox: THREE.Box3,
  count: number,
): [number, number, number][] {
  const size = normBox.getSize(new THREE.Vector3());
  const center = normBox.getCenter(new THREE.Vector3());
  const minZ = normBox.min.z;
  const maxZ = normBox.max.z;
  const depthZ = Math.max(size.z, 0.5);

  const sampled: [number, number, number][] = [];
  let totalVerts = 0;
  for (const sm of sourceMeshes) {
    totalVerts += (sm.geometry.attributes.position as THREE.BufferAttribute).count;
  }
  const stride = Math.max(1, Math.floor(totalVerts / 1400));
  for (const sm of sourceMeshes) {
    const pos = sm.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i += stride) {
      sampled.push([pos.getX(i), pos.getY(i), pos.getZ(i)]);
    }
  }

  // Case 1: elongated snake along Z -> slice centroids from head (+Z) to tail (-Z)
  if (size.x < depthZ * 0.48 && sampled.length >= count * 2) {
    const slices = Math.max(count, 10);
    const acc: { sx: number; sy: number; sz: number; n: number }[] = Array.from(
      { length: slices },
      () => ({ sx: 0, sy: 0, sz: 0, n: 0 }),
    );
    for (const [x, y, z] of sampled) {
      const f = Math.max(0, Math.min(0.9999, (maxZ - z) / depthZ));
      const idx = Math.floor(f * slices);
      acc[idx].sx += x;
      acc[idx].sy += y;
      acc[idx].sz += z;
      acc[idx].n++;
    }
    const curve: [number, number, number][] = [];
    for (let i = 0; i < slices; i++) {
      const a = acc[i];
      if (a.n > 0) {
        curve.push([a.sx / a.n, a.sy / a.n, a.sz / a.n]);
      } else {
        const z = maxZ - ((i + 0.5) / slices) * depthZ;
        curve.push([center.x, center.y, z]);
      }
    }
    return resamplePolyline3D(curve, count);
  }

  // Case 2: wide / coiled snake -> voxel centroids walked greedily along nearest unvisited bins
  if (sampled.length >= 24) {
    const spanMax = Math.max(size.x, size.y, size.z, 0.5);
    const cell = Math.max(0.16, spanMax / 18);
    const bins = new Map<string, { sx: number; sy: number; sz: number; n: number }>();
    for (const [x, y, z] of sampled) {
      const key = `${Math.round(x / cell)},${Math.round(y / cell)},${Math.round(z / cell)}`;
      const existing = bins.get(key);
      if (existing) {
        existing.sx += x;
        existing.sy += y;
        existing.sz += z;
        existing.n++;
      } else {
        bins.set(key, { sx: x, sy: y, sz: z, n: 1 });
      }
    }
    const nodes: [number, number, number][] = Array.from(bins.values()).map((b) => [
      b.sx / b.n,
      b.sy / b.n,
      b.sz / b.n,
    ]);

    if (nodes.length >= 4) {
      // Pick the highest / frontmost outer endpoint as starting head guess
      let startIdx = 0;
      let bestScore = -Infinity;
      for (let i = 0; i < nodes.length; i++) {
        const p = nodes[i];
        const score = p[2] * 0.9 + p[1] * 1.15;
        if (score > bestScore) {
          bestScore = score;
          startIdx = i;
        }
      }

      const visited = new Uint8Array(nodes.length);
      const path: [number, number, number][] = [nodes[startIdx]];
      visited[startIdx] = 1;
      const maxJumpSq = (cell * 4.5) * (cell * 4.5);

      for (let step = 1; step < nodes.length; step++) {
        const cur = path[path.length - 1];
        let nextIdx = -1;
        let nextDistSq = Infinity;
        for (let i = 0; i < nodes.length; i++) {
          if (visited[i]) continue;
          const p = nodes[i];
          const dSq =
            (p[0] - cur[0]) ** 2 + (p[1] - cur[1]) ** 2 + (p[2] - cur[2]) ** 2;
          if (dSq < nextDistSq) {
            nextDistSq = dSq;
            nextIdx = i;
          }
        }
        if (nextIdx === -1 || nextDistSq > maxJumpSq) break;
        visited[nextIdx] = 1;
        path.push(nodes[nextIdx]);
      }

      if (path.length >= 3) {
        // 2-pass smoothing keeps the curve flowing naturally through the body core
        let smoothed = path;
        for (let pass = 0; pass < 2; pass++) {
          const next: [number, number, number][] = [smoothed[0]];
          for (let i = 1; i < smoothed.length - 1; i++) {
            next.push([
              smoothed[i - 1][0] * 0.25 + smoothed[i][0] * 0.5 + smoothed[i + 1][0] * 0.25,
              smoothed[i - 1][1] * 0.25 + smoothed[i][1] * 0.5 + smoothed[i + 1][1] * 0.25,
              smoothed[i - 1][2] * 0.25 + smoothed[i][2] * 0.5 + smoothed[i + 1][2] * 0.25,
            ]);
          }
          next.push(smoothed[smoothed.length - 1]);
          smoothed = next;
        }
        return resamplePolyline3D(smoothed, count);
      }
    }
  }

  // Fallback: straight centerline along +Z to -Z
  const out: [number, number, number][] = [];
  for (let i = 0; i < count; i++) {
    const f = count === 1 ? 0.5 : i / (count - 1);
    const z = maxZ - (0.06 + f * 0.88) * depthZ;
    out.push([center.x, center.y, Math.max(minZ, Math.min(maxZ, z))]);
  }
  return out;
}

interface SerpentHeadSkinInfo {
  headIdx: number;
  headPos: [number, number, number];
  neckPos: [number, number, number];
}

/**
 * Coiled-snake-safe skinning with a rigid head/jaw/eye envelope:
 * - each body vertex binds only to its nearest segment and immediate arc-neighbor segments
 *   so touching coils never glue together or tear;
 * - vertices in the skull, mouth, lower jaw, and eye region lock rigidly to the Head bone
 *   so pitching/turning the head never flattens the jaw or eyes.
 */
function bindSerpentSegments(
  sourceMeshes: { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; name: string }[],
  segments: { idx: number; a: [number, number, number]; b: [number, number, number] }[],
  skeleton: THREE.Skeleton,
  group: THREE.Group,
  blendWidth: number,
  headInfo?: SerpentHeadSkinInfo,
) {
  const sharpness = Math.max(3.2, 7.6 - blendWidth * 18);
  const disposedGeos: THREE.BufferGeometry[] = [];
  let totalVertices = 0;
  let totalTriangles = 0;

  let headDirX = 0;
  let headDirY = 0;
  let headDirZ = 1;
  let headSegLen = 0.45;
  if (headInfo) {
    const dx = headInfo.headPos[0] - headInfo.neckPos[0];
    const dy = headInfo.headPos[1] - headInfo.neckPos[1];
    const dz = headInfo.headPos[2] - headInfo.neckPos[2];
    const len = Math.hypot(dx, dy, dz);
    if (len > 1e-4) {
      headDirX = dx / len;
      headDirY = dy / len;
      headDirZ = dz / len;
      headSegLen = Math.max(0.22, len);
    }
  }
  const headRadiusMax = headSegLen * 1.45;
  const headRadiusMaxSq = headRadiusMax * headRadiusMax;

  for (const sm of sourceMeshes) {
    const geo = sm.geometry;
    disposedGeos.push(geo);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const count = pos.count;
    totalVertices += count;
    totalTriangles += geo.index ? geo.index.count / 3 : count / 3;

    const skinIndices = new Uint16Array(count * 4);
    const skinWeights = new Float32Array(count * 4);

    for (let i = 0; i < count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);

      let bestSeg = 0;
      let bestDistSq = Infinity;
      const distSqList = new Float32Array(segments.length);

      for (let s = 0; s < segments.length; s++) {
        const seg = segments[s];
        const dSq = distSqToSegment(x, y, z, seg.a[0], seg.a[1], seg.a[2], seg.b[0], seg.b[1], seg.b[2]);
        distSqList[s] = dSq;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestSeg = s;
        }
      }

      // Compute rigid head zone (snout, eyes, cheeks, and lower jaw stay 100% solid)
      let headLock = 0;
      if (headInfo && bestSeg <= 1) {
        const relHx = x - headInfo.headPos[0];
        const relHy = y - headInfo.headPos[1];
        const relHz = z - headInfo.headPos[2];
        const alongFromHead = relHx * headDirX + relHy * headDirY + relHz * headDirZ;
        const alongFromNeck = alongFromHead + headSegLen;
        const perpSq = Math.max(0, relHx * relHx + relHy * relHy + relHz * relHz - alongFromHead * alongFromHead);

        // Lock everything from slightly behind the skull/jaw center through the full snout
        if (perpSq <= headRadiusMaxSq && alongFromNeck >= headSegLen * 0.35) {
          headLock = smoothstep(headSegLen * 0.35, headSegLen * 0.72, alongFromNeck);
        }
      }

      if (headInfo && headLock >= 0.98) {
        skinIndices[i * 4] = headInfo.headIdx;
        skinWeights[i * 4] = 1;
        continue;
      }

      // Only allow immediate neighbors along the spine chain (prevents coil cross-bleed!)
      const start = Math.max(0, bestSeg - 1);
      const end = Math.min(segments.length - 1, bestSeg + 1);
      const scored: [number, number][] = [];
      let sum = 0;
      for (let s = start; s <= end; s++) {
        const w = 1 / Math.pow(distSqList[s] + 0.004, sharpness * 0.5);
        scored.push([segments[s].idx, w]);
        sum += w;
      }

      // Normalize base weights and blend cleanly into the rigid head lock when in the neck collar
      const outMap = new Map<number, number>();
      const bodyScale = 1 - headLock;
      for (const [idx, rawW] of scored) {
        const w = (sum > 0 ? rawW / sum : 0) * bodyScale;
        outMap.set(idx, (outMap.get(idx) ?? 0) + w);
      }
      if (headInfo && headLock > 0) {
        outMap.set(headInfo.headIdx, (outMap.get(headInfo.headIdx) ?? 0) + headLock);
      }

      const finalScored = Array.from(outMap.entries()).sort((a, b) => b[1] - a[1]);
      let finalSum = 0;
      const slots = Math.min(4, finalScored.length);
      for (let k = 0; k < slots; k++) finalSum += finalScored[k][1];
      for (let k = 0; k < slots; k++) {
        skinIndices[i * 4 + k] = finalScored[k][0];
        skinWeights[i * 4 + k] = finalSum > 0 ? finalScored[k][1] / finalSum : k === 0 ? 1 : 0;
      }
    }

    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

    const mat = sm.material;
    const matList = Array.isArray(mat) ? mat : [mat];
    for (const m of matList) {
      if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        (m as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
      }
    }

    const skinned = new THREE.SkinnedMesh(geo, mat);
    skinned.name = sm.name;
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.frustumCulled = false;
    skinned.bind(skeleton);
    group.add(skinned);
  }

  return {
    meshes: sourceMeshes.length,
    vertices: totalVertices,
    triangles: Math.round(totalTriangles),
    dispose: () => {
      for (const g of disposedGeos) g.dispose();
    },
  };
}

function buildSerpentAutoRig(
  parsed: ParsedUploadedGlb,
  config: RigConfig,
  customJoints?: CustomJointPositions | null,
): AutoRiggedModelResult {
  const { sourceMeshes, normBox } = extractNormalizedMeshes(parsed, config, 4.2, true);
  const floorOffsetY = -1.58 - normBox.min.y;
  const segCount = clampSerpentSegments(config.serpentSegments);
  const order = getSerpentJointOrder(segCount); // [Head, Spine1, ..., SpineK, Tail1, Tail2]

  const hasFullCustom =
    customJoints && order.every((n) => Array.isArray(customJoints[n]));

  let positions: [number, number, number][];
  if (hasFullCustom && customJoints) {
    positions = order.map((n) => customJoints[n]!);
  } else if (customJoints) {
    // If custom joints exist from a different segment count, resample gracefully
    const present: [number, number, number][] = [];
    for (const key of Object.keys(customJoints) as JointName[]) {
      if (key === 'Root') continue;
      if (key === 'Head' || key.startsWith('Spine') || key === 'Tail1' || key === 'Tail2') {
        const val = customJoints[key];
        if (val) present.push(val);
      }
    }
    if (present.length >= 2) {
      positions = resamplePolyline3D(present, order.length);
    } else {
      positions = estimateSerpentCenterline(sourceMeshes, normBox, order.length);
    }
  } else {
    positions = estimateSerpentCenterline(sourceMeshes, normBox, order.length);
  }

  const wp: Partial<Record<JointName, [number, number, number]>> = {};
  for (let i = 0; i < order.length; i++) {
    wp[order[i]] = positions[i];
  }

  const midIdx = Math.floor(order.length / 2);
  const midName = order[midIdx];
  wp.Root = customJoints?.Root ?? [...wp[midName]!];

  // Build parent-child bone tree radiating outward from the middle spine bone
  const bonesByName = new Map<JointName, THREE.Bone>();
  const Root = new THREE.Bone();
  Root.name = 'Root';
  Root.position.set(wp.Root[0], wp.Root[1], wp.Root[2]);
  bonesByName.set('Root', Root);

  const midBone = new THREE.Bone();
  midBone.name = midName;
  midBone.position.copy(makeRel(wp[midName]!, wp.Root));
  Root.add(midBone);
  bonesByName.set(midName, midBone);

  // Forward chain: midIdx - 1 -> ... -> 0 (Head)
  let prevBone = midBone;
  let prevPos = wp[midName]!;
  for (let i = midIdx - 1; i >= 0; i--) {
    const name = order[i];
    const b = new THREE.Bone();
    b.name = name;
    b.position.copy(makeRel(wp[name]!, prevPos));
    prevBone.add(b);
    bonesByName.set(name, b);
    prevBone = b;
    prevPos = wp[name]!;
  }

  // Backward chain: midIdx + 1 -> ... -> order.length - 1 (Tail2)
  prevBone = midBone;
  prevPos = wp[midName]!;
  for (let i = midIdx + 1; i < order.length; i++) {
    const name = order[i];
    const b = new THREE.Bone();
    b.name = name;
    b.position.copy(makeRel(wp[name]!, prevPos));
    prevBone.add(b);
    bonesByName.set(name, b);
    prevBone = b;
    prevPos = wp[name]!;
  }

  const boneList: THREE.Bone[] = [Root];
  for (const name of order) {
    boneList.push(bonesByName.get(name)!);
  }

  const restTransforms: RestTransformMap = new Map();
  for (const b of boneList) {
    restTransforms.set(b.name, { position: b.position.clone(), quaternion: b.quaternion.clone() });
  }

  const group = new THREE.Group();
  group.name = 'Serpente_AutoRig';
  group.position.y = floorOffsetY;
  group.add(Root);
  group.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(boneList);

  // Ordered chain segments for coiled-safe arc-neighbor skinning
  const segments: { idx: number; a: [number, number, number]; b: [number, number, number] }[] = [];
  for (let i = 0; i < order.length; i++) {
    const boneIdx = i + 1; // Root is index 0
    const cur = wp[order[i]]!;
    if (i === 0) {
      const next = wp[order[1]]!;
      const dx = cur[0] - next[0];
      const dy = cur[1] - next[1];
      const dz = cur[2] - next[2];
      // Cover slightly behind the Head marker (skull/jaw base) through well past the snout
      const back: [number, number, number] = [cur[0] - dx * 0.28, cur[1] - dy * 0.28, cur[2] - dz * 0.28];
      const ext: [number, number, number] = [cur[0] + dx * 0.9, cur[1] + dy * 0.9, cur[2] + dz * 0.9];
      segments.push({ idx: boneIdx, a: back, b: ext });
    } else if (i === order.length - 1) {
      const prev = wp[order[i - 1]]!;
      const dx = cur[0] - prev[0];
      const dy = cur[1] - prev[1];
      const dz = cur[2] - prev[2];
      const ext: [number, number, number] = [cur[0] + dx * 0.65, cur[1] + dy * 0.65, cur[2] + dz * 0.65];
      segments.push({ idx: boneIdx, a: prev, b: ext });
    } else {
      const prev = wp[order[i - 1]]!;
      segments.push({ idx: boneIdx, a: prev, b: cur });
    }
  }

  const headInfo: SerpentHeadSkinInfo = {
    headIdx: 1,
    headPos: wp[order[0]]!,
    neckPos: wp[order[1]]!,
  };

  const skinStats = bindSerpentSegments(
    sourceMeshes,
    segments,
    skeleton,
    group,
    config.blendWidth,
    headInfo,
  );
  return {
    group,
    bones: boneList,
    boneWorldPositions: wp,
    restTransforms,
    stats: {
      meshes: skinStats.meshes,
      vertices: skinStats.vertices,
      triangles: skinStats.triangles,
      bonesCount: boneList.length,
    },
    dispose: skinStats.dispose,
  };
}

function buildAquaticAutoRig(
  parsed: ParsedUploadedGlb,
  config: RigConfig,
  customJoints?: CustomJointPositions | null,
): AutoRiggedModelResult {
  const { sourceMeshes, normBox } = extractNormalizedMeshes(parsed, config, 3.8, true);
  const normSize = normBox.getSize(new THREE.Vector3());
  const normCenter = normBox.getCenter(new THREE.Vector3());
  const halfW = Math.max(normSize.x * 0.5, 0.3);
  const heightY = Math.max(normSize.y, 0.3);
  const depthZ = Math.max(normSize.z, 0.5);
  const cy = normCenter.y;
  const cz = normCenter.z;

  const defaults: Record<string, [number, number, number]> = {
    Root: [0, cy, cz],
    Spine: [0, cy, cz],
    Head: [0, cy, cz + depthZ * 0.28],
    Tail1: [0, cy, cz - depthZ * 0.18],
    Tail2: [0, cy, cz - depthZ * 0.34],
    TailFin: [0, cy, cz - depthZ * 0.46],
    FinL: [halfW * 0.55, cy - heightY * 0.16, cz + depthZ * 0.1],
    FinR: [-halfW * 0.55, cy - heightY * 0.16, cz + depthZ * 0.1],
    DorsalFin: [0, cy + heightY * 0.38, cz - depthZ * 0.06],
  };

  const getP = (n: JointName): [number, number, number] => customJoints?.[n] ?? defaults[n];
  const wp: Partial<Record<JointName, [number, number, number]>> = {
    Spine: getP('Spine'),
    Head: getP('Head'),
    Tail1: getP('Tail1'),
    Tail2: getP('Tail2'),
    TailFin: getP('TailFin'),
    FinL: getP('FinL'),
    FinR: getP('FinR'),
    DorsalFin: getP('DorsalFin'),
  };
  wp.Root = customJoints?.Spine ?? wp.Spine!;

  const mkBone = (name: JointName, parent?: THREE.Bone, pPos?: [number, number, number]) => {
    const b = new THREE.Bone();
    b.name = name;
    if (parent && pPos) {
      b.position.copy(makeRel(wp[name]!, pPos));
      parent.add(b);
    } else {
      b.position.set(wp[name]![0], wp[name]![1], wp[name]![2]);
    }
    return b;
  };

  const Root = mkBone('Root');
  const Spine = mkBone('Spine', Root, wp.Root!);
  const Head = mkBone('Head', Spine, wp.Spine!);
  const Tail1 = mkBone('Tail1', Spine, wp.Spine!);
  const Tail2 = mkBone('Tail2', Tail1, wp.Tail1!);
  const TailFin = mkBone('TailFin', Tail2, wp.Tail2!);
  const FinL = mkBone('FinL', Spine, wp.Spine!);
  const FinR = mkBone('FinR', Spine, wp.Spine!);
  const DorsalFin = mkBone('DorsalFin', Spine, wp.Spine!);

  const boneList = [Root, Head, Spine, Tail1, Tail2, TailFin, FinL, FinR, DorsalFin];
  const restTransforms: RestTransformMap = new Map();
  for (const b of boneList) {
    restTransforms.set(b.name, { position: b.position.clone(), quaternion: b.quaternion.clone() });
  }

  const group = new THREE.Group();
  group.name = 'Aquatico_AutoRig';
  group.add(Root);
  group.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(boneList);
  const segments = [
    { idx: 1, a: wp.Head!, b: [wp.Head![0], wp.Head![1], normBox.max.z] as [number, number, number], weightBias: 0.9 },
    { idx: 2, a: wp.Spine!, b: wp.Head!, weightBias: 0.78 },
    { idx: 3, a: wp.Tail1!, b: wp.Spine!, weightBias: 1.0 },
    { idx: 4, a: wp.Tail2!, b: wp.Tail1!, weightBias: 1.0 },
    { idx: 5, a: [wp.TailFin![0], wp.TailFin![1], normBox.min.z] as [number, number, number], b: wp.Tail2!, weightBias: 0.95 },
    { idx: 6, a: wp.FinL!, b: [wp.FinL![0] + halfW * 0.25, wp.FinL![1], wp.FinL![2] - 0.14] as [number, number, number], weightBias: 0.95 },
    { idx: 7, a: wp.FinR!, b: [wp.FinR![0] - halfW * 0.25, wp.FinR![1], wp.FinR![2] - 0.14] as [number, number, number], weightBias: 0.95 },
    { idx: 8, a: wp.DorsalFin!, b: [wp.DorsalFin![0], normBox.max.y, wp.DorsalFin![2] - 0.12] as [number, number, number], weightBias: 0.95 },
  ];

  const skinStats = bindClosestSegments(sourceMeshes, segments, skeleton, group, config.blendWidth);
  return {
    group,
    bones: boneList,
    boneWorldPositions: wp,
    restTransforms,
    stats: {
      meshes: skinStats.meshes,
      vertices: skinStats.vertices,
      triangles: skinStats.triangles,
      bonesCount: boneList.length,
    },
    dispose: skinStats.dispose,
  };
}

function buildAmphibianAutoRig(
  parsed: ParsedUploadedGlb,
  config: RigConfig,
  customJoints?: CustomJointPositions | null,
): AutoRiggedModelResult {
  const { sourceMeshes, normBox } = extractNormalizedMeshes(parsed, config, 2.8, true);
  const normSize = normBox.getSize(new THREE.Vector3());
  const normCenter = normBox.getCenter(new THREE.Vector3());
  const halfW = Math.max(normSize.x * 0.5, 0.35);
  const heightY = Math.max(normSize.y, 0.35);
  const depthZ = Math.max(normSize.z, 0.35);

  const floorOffsetY = -1.05;
  const cy = normCenter.y;
  const cz = normCenter.z;

  const defaults: Record<string, [number, number, number]> = {
    Root: [0, 0, 0],
    Spine: [0, cy, cz],
    Head: [0, cy + heightY * 0.14, cz + depthZ * 0.34],
    Tail: [0, cy - heightY * 0.04, cz - depthZ * 0.36],
    ArmL_Shoulder: [halfW * 0.42, cy - heightY * 0.06, cz + depthZ * 0.2],
    ArmL_Elbow: [halfW * 0.72, cy - heightY * 0.2, cz + depthZ * 0.3],
    ArmL_Hand: [halfW * 0.85, normBox.min.y + 0.08, cz + depthZ * 0.38],
    ArmR_Shoulder: [-halfW * 0.42, cy - heightY * 0.06, cz + depthZ * 0.2],
    ArmR_Elbow: [-halfW * 0.72, cy - heightY * 0.2, cz + depthZ * 0.3],
    ArmR_Hand: [-halfW * 0.85, normBox.min.y + 0.08, cz + depthZ * 0.38],
    LegL_Hip: [halfW * 0.4, cy - heightY * 0.08, cz - depthZ * 0.2],
    LegL_Knee: [halfW * 0.82, cy + heightY * 0.08, cz - depthZ * 0.12],
    LegL_Foot: [halfW * 0.9, normBox.min.y + 0.08, cz - depthZ * 0.32],
    LegR_Hip: [-halfW * 0.4, cy - heightY * 0.08, cz - depthZ * 0.2],
    LegR_Knee: [-halfW * 0.82, cy + heightY * 0.08, cz - depthZ * 0.12],
    LegR_Foot: [-halfW * 0.9, normBox.min.y + 0.08, cz - depthZ * 0.32],
  };

  const getP = (n: JointName): [number, number, number] => customJoints?.[n] ?? defaults[n];

  const wp: Partial<Record<JointName, [number, number, number]>> = {
    Spine: getP('Spine'),
    Head: getP('Head'),
    Tail: getP('Tail'),
    ArmL_Shoulder: getP('ArmL_Shoulder'),
    ArmL_Elbow: getP('ArmL_Elbow'),
    ArmL_Hand: getP('ArmL_Hand'),
    ArmR_Shoulder: getP('ArmR_Shoulder'),
    ArmR_Elbow: getP('ArmR_Elbow'),
    ArmR_Hand: getP('ArmR_Hand'),
    LegL_Hip: getP('LegL_Hip'),
    LegL_Knee: getP('LegL_Knee'),
    LegL_Foot: getP('LegL_Foot'),
    LegR_Hip: getP('LegR_Hip'),
    LegR_Knee: getP('LegR_Knee'),
    LegR_Foot: getP('LegR_Foot'),
  };
  wp.Root = customJoints?.Spine ?? customJoints?.Root ?? wp.Spine!;

  // Bone hierarchy (indices 0..15)
  const Root = new THREE.Bone();
  Root.name = 'Root';
  Root.position.set(wp.Root![0], wp.Root![1], wp.Root![2]);

  const Spine = new THREE.Bone();
  Spine.name = 'Spine';
  Spine.position.copy(makeRel(wp.Spine!, wp.Root!));
  Root.add(Spine);

  const Head = new THREE.Bone();
  Head.name = 'Head';
  Head.position.copy(makeRel(wp.Head!, wp.Spine!));
  Spine.add(Head);

  const Tail = new THREE.Bone();
  Tail.name = 'Tail';
  Tail.position.copy(makeRel(wp.Tail!, wp.Spine!));
  Spine.add(Tail);

  const ArmL_Shoulder = new THREE.Bone();
  ArmL_Shoulder.name = 'ArmL_Shoulder';
  ArmL_Shoulder.position.copy(makeRel(wp.ArmL_Shoulder!, wp.Spine!));
  Spine.add(ArmL_Shoulder);

  const ArmL_Elbow = new THREE.Bone();
  ArmL_Elbow.name = 'ArmL_Elbow';
  ArmL_Elbow.position.copy(makeRel(wp.ArmL_Elbow!, wp.ArmL_Shoulder!));
  ArmL_Shoulder.add(ArmL_Elbow);

  const ArmL_Hand = new THREE.Bone();
  ArmL_Hand.name = 'ArmL_Hand';
  ArmL_Hand.position.copy(makeRel(wp.ArmL_Hand!, wp.ArmL_Elbow!));
  ArmL_Elbow.add(ArmL_Hand);

  const ArmR_Shoulder = new THREE.Bone();
  ArmR_Shoulder.name = 'ArmR_Shoulder';
  ArmR_Shoulder.position.copy(makeRel(wp.ArmR_Shoulder!, wp.Spine!));
  Spine.add(ArmR_Shoulder);

  const ArmR_Elbow = new THREE.Bone();
  ArmR_Elbow.name = 'ArmR_Elbow';
  ArmR_Elbow.position.copy(makeRel(wp.ArmR_Elbow!, wp.ArmR_Shoulder!));
  ArmR_Shoulder.add(ArmR_Elbow);

  const ArmR_Hand = new THREE.Bone();
  ArmR_Hand.name = 'ArmR_Hand';
  ArmR_Hand.position.copy(makeRel(wp.ArmR_Hand!, wp.ArmR_Elbow!));
  ArmR_Elbow.add(ArmR_Hand);

  const LegL_Hip = new THREE.Bone();
  LegL_Hip.name = 'LegL_Hip';
  LegL_Hip.position.copy(makeRel(wp.LegL_Hip!, wp.Spine!));
  Spine.add(LegL_Hip);

  const LegL_Knee = new THREE.Bone();
  LegL_Knee.name = 'LegL_Knee';
  LegL_Knee.position.copy(makeRel(wp.LegL_Knee!, wp.LegL_Hip!));
  LegL_Hip.add(LegL_Knee);

  const LegL_Foot = new THREE.Bone();
  LegL_Foot.name = 'LegL_Foot';
  LegL_Foot.position.copy(makeRel(wp.LegL_Foot!, wp.LegL_Knee!));
  LegL_Knee.add(LegL_Foot);

  const LegR_Hip = new THREE.Bone();
  LegR_Hip.name = 'LegR_Hip';
  LegR_Hip.position.copy(makeRel(wp.LegR_Hip!, wp.Spine!));
  Spine.add(LegR_Hip);

  const LegR_Knee = new THREE.Bone();
  LegR_Knee.name = 'LegR_Knee';
  LegR_Knee.position.copy(makeRel(wp.LegR_Knee!, wp.LegR_Hip!));
  LegR_Hip.add(LegR_Knee);

  const LegR_Foot = new THREE.Bone();
  LegR_Foot.name = 'LegR_Foot';
  LegR_Foot.position.copy(makeRel(wp.LegR_Foot!, wp.LegR_Knee!));
  LegR_Knee.add(LegR_Foot);

  const boneList = [
    Root,
    Spine,
    Head,
    Tail,
    ArmL_Shoulder,
    ArmL_Elbow,
    ArmL_Hand,
    ArmR_Shoulder,
    ArmR_Elbow,
    ArmR_Hand,
    LegL_Hip,
    LegL_Knee,
    LegL_Foot,
    LegR_Hip,
    LegR_Knee,
    LegR_Foot,
  ];

  const restTransforms: RestTransformMap = new Map();
  for (const b of boneList) {
    restTransforms.set(b.name, {
      position: b.position.clone(),
      quaternion: b.quaternion.clone(),
    });
  }

  const group = new THREE.Group();
  group.name = 'Anfibio_AutoRig';
  group.position.y = floorOffsetY;
  group.add(Root);
  group.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(boneList);

  // Segment definitions for closest-bone tetrapod skinning (independent per limb!)
  const segments: { idx: number; a: [number, number, number]; b: [number, number, number]; weightBias: number }[] = [
    { idx: 1, a: wp.Spine!, b: [wp.Spine![0], wp.Spine![1], wp.Spine![2] + 0.05], weightBias: 0.72 },
    { idx: 2, a: wp.Head!, b: [wp.Head![0], wp.Head![1], wp.Head![2] + depthZ * 0.22], weightBias: 0.9 },
    { idx: 3, a: wp.Tail!, b: [wp.Tail![0], wp.Tail![1], wp.Tail![2] - depthZ * 0.24], weightBias: 0.95 },
    { idx: 4, a: wp.ArmL_Shoulder!, b: wp.ArmL_Elbow!, weightBias: 1.0 },
    { idx: 5, a: wp.ArmL_Elbow!, b: wp.ArmL_Hand!, weightBias: 1.0 },
    { idx: 6, a: wp.ArmL_Hand!, b: [wp.ArmL_Hand![0], wp.ArmL_Hand![1], wp.ArmL_Hand![2] + 0.14], weightBias: 1.0 },
    { idx: 7, a: wp.ArmR_Shoulder!, b: wp.ArmR_Elbow!, weightBias: 1.0 },
    { idx: 8, a: wp.ArmR_Elbow!, b: wp.ArmR_Hand!, weightBias: 1.0 },
    { idx: 9, a: wp.ArmR_Hand!, b: [wp.ArmR_Hand![0], wp.ArmR_Hand![1], wp.ArmR_Hand![2] + 0.14], weightBias: 1.0 },
    { idx: 10, a: wp.LegL_Hip!, b: wp.LegL_Knee!, weightBias: 1.0 },
    { idx: 11, a: wp.LegL_Knee!, b: wp.LegL_Foot!, weightBias: 1.0 },
    { idx: 12, a: wp.LegL_Foot!, b: [wp.LegL_Foot![0], wp.LegL_Foot![1], wp.LegL_Foot![2] + 0.14], weightBias: 1.0 },
    { idx: 13, a: wp.LegR_Hip!, b: wp.LegR_Knee!, weightBias: 1.0 },
    { idx: 14, a: wp.LegR_Knee!, b: wp.LegR_Foot!, weightBias: 1.0 },
    { idx: 15, a: wp.LegR_Foot!, b: [wp.LegR_Foot![0], wp.LegR_Foot![1], wp.LegR_Foot![2] + 0.14], weightBias: 1.0 },
  ];

  // Crispness exponent: higher = firmer segments with less volume loss
  const sharpness = Math.max(2.2, 6.0 - config.blendWidth * 20);
  const disposedGeos: THREE.BufferGeometry[] = [];
  let totalVertices = 0;
  let totalTriangles = 0;

  for (const sm of sourceMeshes) {
    const geo = sm.geometry;
    disposedGeos.push(geo);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const count = pos.count;
    totalVertices += count;
    totalTriangles += geo.index ? geo.index.count / 3 : count / 3;

    const skinIndices = new Uint16Array(count * 4);
    const skinWeights = new Float32Array(count * 4);

    for (let i = 0; i < count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);

      const scored: [number, number][] = [];
      for (let s = 0; s < segments.length; s++) {
        const seg = segments[s];
        const dSq = distSqToSegment(
          x,
          y,
          z,
          seg.a[0],
          seg.a[1],
          seg.a[2],
          seg.b[0],
          seg.b[1],
          seg.b[2],
        );
        const w = 1 / Math.pow(dSq * seg.weightBias + 0.008, sharpness * 0.5);
        scored.push([seg.idx, w]);
      }

      scored.sort((a, b) => b[1] - a[1]);
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += scored[k][1];

      for (let k = 0; k < 4; k++) {
        skinIndices[i * 4 + k] = scored[k][0];
        skinWeights[i * 4 + k] = scored[k][1] / sum;
      }
    }

    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

    const mat = sm.material;
    const matList = Array.isArray(mat) ? mat : [mat];
    for (const m of matList) {
      if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        (m as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
      }
    }

    const skinned = new THREE.SkinnedMesh(geo, mat);
    skinned.name = sm.name;
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.frustumCulled = false;
    skinned.bind(skeleton);
    group.add(skinned);
  }

  return {
    group,
    bones: boneList,
    boneWorldPositions: wp,
    restTransforms,
    stats: {
      meshes: sourceMeshes.length,
      vertices: totalVertices,
      triangles: Math.round(totalTriangles),
      bonesCount: boneList.length,
    },
    dispose: () => {
      for (const g of disposedGeos) g.dispose();
    },
  };
}

function buildBirdAutoRig(
  parsed: ParsedUploadedGlb,
  config: RigConfig,
  customJoints?: CustomJointPositions | null,
): AutoRiggedModelResult {
  const { sourceMeshes, normBox } = extractNormalizedMeshes(parsed, config, 4.2, false);
  const normSize = normBox.getSize(new THREE.Vector3());
  const normCenter = normBox.getCenter(new THREE.Vector3());
  const halfW = Math.max(normSize.x * 0.5, 0.25);
  const heightY = Math.max(normSize.y, 0.25);
  const minZ = normBox.min.z;
  const maxZ = normBox.max.z;
  const depthZ = Math.max(maxZ - minZ, 0.25);

  const wingStartFrac = Math.min(0.4, Math.max(0.05, config.wingStart));
  const elbowFrac = Math.min(0.75, Math.max(wingStartFrac + 0.08, config.elbowPos));
  const tipFrac = Math.min(0.95, Math.max(elbowFrac + 0.08, config.tipPos));

  const wingStartX = halfW * wingStartFrac;
  const elbowX = halfW * elbowFrac;
  const tipX = halfW * tipFrac;
  const wingY = normCenter.y + heightY * config.wingYOffset;
  const wingZ = normCenter.z + depthZ * config.wingZOffset;

  const dihedralSlope = Math.tan(
    THREE.MathUtils.degToRad(Math.max(-45, Math.min(45, config.wingDihedralDeg))),
  );
  const sweepSlope = Math.tan(
    THREE.MathUtils.degToRad(Math.max(-45, Math.min(45, config.wingSweepDeg))),
  );

  const elbowSegLen = elbowX - wingStartX;
  const tipSegLen = tipX - elbowX;

  const elbowY = wingY + elbowSegLen * dihedralSlope;
  const tipY = elbowY + tipSegLen * dihedralSlope;
  const elbowZ = wingZ - elbowSegLen * sweepSlope;
  const tipZ = elbowZ - tipSegLen * sweepSlope;

  const tailZDef = Math.max(
    minZ + 0.04,
    Math.min(normCenter.z - 0.02, normCenter.z + depthZ * config.tailStart),
  );
  const tailYDef = normCenter.y + heightY * config.tailYOffset;

  const neckZDef = Math.min(
    maxZ - 0.1,
    Math.max(normCenter.z + 0.02, normCenter.z + depthZ * config.headStart),
  );
  const headZDef = Math.min(maxZ - 0.03, neckZDef + depthZ * 0.14);
  const headYDef = normCenter.y + heightY * config.headYOffset;

  const defaults: Record<string, [number, number, number]> = {
    Root: [0, 0, 0],
    Spine: [0, 0, 0],
    Neck: [0, headYDef * 0.65, neckZDef],
    Head: [0, headYDef, headZDef],
    Tail: [0, tailYDef, tailZDef],
    WingL_Shoulder: [wingStartX, wingY, wingZ],
    WingL_Elbow: [elbowX, elbowY, elbowZ],
    WingL_Tip: [tipX, tipY, tipZ],
    WingR_Shoulder: [-wingStartX, wingY, wingZ],
    WingR_Elbow: [-elbowX, elbowY, elbowZ],
    WingR_Tip: [-tipX, tipY, tipZ],
  };

  const wp: Record<string, [number, number, number]> = {
    Root: customJoints?.Spine ?? customJoints?.Root ?? defaults.Root,
    Spine: customJoints?.Spine ?? defaults.Spine,
    Neck: customJoints?.Neck ?? defaults.Neck,
    Head: customJoints?.Head ?? defaults.Head,
    Tail: customJoints?.Tail ?? defaults.Tail,
    WingL_Shoulder: customJoints?.WingL_Shoulder ?? defaults.WingL_Shoulder,
    WingL_Elbow: customJoints?.WingL_Elbow ?? defaults.WingL_Elbow,
    WingL_Tip: customJoints?.WingL_Tip ?? defaults.WingL_Tip,
    WingR_Shoulder: customJoints?.WingR_Shoulder ?? defaults.WingR_Shoulder,
    WingR_Elbow: customJoints?.WingR_Elbow ?? defaults.WingR_Elbow,
    WingR_Tip: customJoints?.WingR_Tip ?? defaults.WingR_Tip,
  };

  const Root = new THREE.Bone();
  Root.name = 'Root';
  Root.position.set(wp.Root[0], wp.Root[1], wp.Root[2]);

  const Spine = new THREE.Bone();
  Spine.name = 'Spine';
  Spine.position.copy(makeRel(wp.Spine, wp.Root));
  Root.add(Spine);

  const Neck = new THREE.Bone();
  Neck.name = 'Neck';
  Neck.position.copy(makeRel(wp.Neck, wp.Spine));
  Spine.add(Neck);

  const Head = new THREE.Bone();
  Head.name = 'Head';
  Head.position.copy(makeRel(wp.Head, wp.Neck));
  Neck.add(Head);

  const Tail = new THREE.Bone();
  Tail.name = 'Tail';
  Tail.position.copy(makeRel(wp.Tail, wp.Spine));
  Spine.add(Tail);

  const WingL_Shoulder = new THREE.Bone();
  WingL_Shoulder.name = 'WingL_Shoulder';
  WingL_Shoulder.position.copy(makeRel(wp.WingL_Shoulder, wp.Spine));
  Spine.add(WingL_Shoulder);

  const WingL_Elbow = new THREE.Bone();
  WingL_Elbow.name = 'WingL_Elbow';
  WingL_Elbow.position.copy(makeRel(wp.WingL_Elbow, wp.WingL_Shoulder));
  WingL_Shoulder.add(WingL_Elbow);

  const WingL_Tip = new THREE.Bone();
  WingL_Tip.name = 'WingL_Tip';
  WingL_Tip.position.copy(makeRel(wp.WingL_Tip, wp.WingL_Elbow));
  WingL_Elbow.add(WingL_Tip);

  const WingR_Shoulder = new THREE.Bone();
  WingR_Shoulder.name = 'WingR_Shoulder';
  WingR_Shoulder.position.copy(makeRel(wp.WingR_Shoulder, wp.Spine));
  Spine.add(WingR_Shoulder);

  const WingR_Elbow = new THREE.Bone();
  WingR_Elbow.name = 'WingR_Elbow';
  WingR_Elbow.position.copy(makeRel(wp.WingR_Elbow, wp.WingR_Shoulder));
  WingR_Shoulder.add(WingR_Elbow);

  const WingR_Tip = new THREE.Bone();
  WingR_Tip.name = 'WingR_Tip';
  WingR_Tip.position.copy(makeRel(wp.WingR_Tip, wp.WingR_Elbow));
  WingR_Elbow.add(WingR_Tip);

  const boneList = [
    Root,
    Spine,
    Neck,
    Head,
    Tail,
    WingL_Shoulder,
    WingL_Elbow,
    WingL_Tip,
    WingR_Shoulder,
    WingR_Elbow,
    WingR_Tip,
  ];

  const restTransforms: RestTransformMap = new Map();
  for (const b of boneList) {
    restTransforms.set(b.name, {
      position: b.position.clone(),
      quaternion: b.quaternion.clone(),
    });
  }

  const group = new THREE.Group();
  group.name = 'Arara_AutoRig';
  group.add(Root);
  group.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(boneList);

  const spineP = wp.Spine;
  const neckP = wp.Neck;
  const headP = wp.Head;
  const tailP = wp.Tail;
  const wLS = wp.WingL_Shoulder;
  const wLE = wp.WingL_Elbow;
  const wLT = wp.WingL_Tip;
  const wRS = wp.WingR_Shoulder;
  const wRE = wp.WingR_Elbow;
  const wRT = wp.WingR_Tip;

  const neckDir = safeDir(spineP[0], spineP[1], spineP[2], neckP[0], neckP[1], neckP[2], 0, 0, 1);
  const headDir = safeDir(neckP[0], neckP[1], neckP[2], headP[0], headP[1], headP[2], 0, 0, 1);
  const tailDir = safeDir(spineP[0], spineP[1], spineP[2], tailP[0], tailP[1], tailP[2], 0, 0, -1);

  const wLDir = safeDir(wLS[0], wLS[1], wLS[2], wLT[0], wLT[1], wLT[2], 1, 0, 0);
  const wRDir = safeDir(wRS[0], wRS[1], wRS[2], wRT[0], wRT[1], wRT[2], -1, 0, 0);

  const elbowDistL = dotAlong(wLE[0], wLE[1], wLE[2], wLS[0], wLS[1], wLS[2], wLDir[0], wLDir[1], wLDir[2]);
  const tipDistL = dotAlong(wLT[0], wLT[1], wLT[2], wLS[0], wLS[1], wLS[2], wLDir[0], wLDir[1], wLDir[2]);

  const elbowDistR = dotAlong(wRE[0], wRE[1], wRE[2], wRS[0], wRS[1], wRS[2], wRDir[0], wRDir[1], wRDir[2]);
  const tipDistR = dotAlong(wRT[0], wRT[1], wRT[2], wRS[0], wRS[1], wRS[2], wRDir[0], wRDir[1], wRDir[2]);

  const headMid: [number, number, number] = [
    (neckP[0] + headP[0]) * 0.5,
    (neckP[1] + headP[1]) * 0.5,
    (neckP[2] + headP[2]) * 0.5,
  ];
  const beakCutZ = Math.max(
    Math.min(neckP[2], headP[2]) + 0.02,
    headMid[2],
  );
  const neckRefY = Math.min(neckP[1], headP[1]);

  const softBlend = Math.max(0.025, config.blendWidth * halfW);
  const wingBlendWidth = config.wingRigid ? Math.min(softBlend, 0.045 * halfW) : softBlend;
  const tailBlend = config.tailRigid
    ? Math.max(0.015, depthZ * 0.026)
    : Math.max(0.05, config.blendWidth * depthZ * 0.65);
  const neckBlend = Math.max(0.035, config.blendWidth * depthZ * 0.45);
  // Keep skull/beak collar crisp so linear blend skinning never flattens the face on head turns
  const headTrans = Math.max(0.018, Math.min(0.048, neckBlend * 0.55));

  const protectFactor = Math.max(0, Math.min(1, config.bodyProtect));
  const avgShoulderHalfX = Math.max(
    0.12,
    (Math.abs(wLS[0] - spineP[0]) + Math.abs(wRS[0] - spineP[0])) * 0.5,
  );
  const protectHalfX = avgShoulderHalfX + protectFactor * halfW * 0.14;
  const protectHalfY = heightY * (0.14 + protectFactor * 0.34);

  // Lateral corridor enclosing skull, cheeks and hooked beak without touching spread wings
  const headCorridorInner = Math.max(0.16, Math.min(halfW * 0.48, avgShoulderHalfX * 0.92));
  const headCorridorOuter = Math.max(
    headCorridorInner + 0.08,
    Math.min(halfW * 0.65, Math.max(0.28, avgShoulderHalfX * 1.25)),
  );
  const neckMinZForHead = Math.min(neckP[2], headP[2]) - Math.max(0.28, depthZ * 0.22);

  const disposedGeos: THREE.BufferGeometry[] = [];
  let totalVertices = 0;
  let totalTriangles = 0;

  for (const sm of sourceMeshes) {
    const geo = sm.geometry;
    disposedGeos.push(geo);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const count = pos.count;
    totalVertices += count;
    totalTriangles += geo.index ? geo.index.count / 3 : count / 3;

    const skinIndices = new Uint16Array(count * 4);
    const skinWeights = new Float32Array(count * 4);

    for (let i = 0; i < count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);

      const relX = x - spineP[0];
      const absRelX = Math.abs(relX);
      const isLeft = relX >= 0;

      const shoulderIdx = isLeft ? 5 : 8;
      const elbowIdx = isLeft ? 6 : 9;
      const tipIdx = isLeft ? 7 : 10;

      const wS = isLeft ? wLS : wRS;
      const wDir = isLeft ? wLDir : wRDir;
      const elbowD = isLeft ? elbowDistL : elbowDistR;
      const tipD = isLeft ? tipDistL : tipDistR;

      const alongWing = dotAlong(x, y, z, wS[0], wS[1], wS[2], wDir[0], wDir[1], wDir[2]);

      const alongTail = dotAlong(x, y, z, tailP[0], tailP[1], tailP[2], tailDir[0], tailDir[1], tailDir[2]);
      const tailMaskRaw = smoothstep(-tailBlend, tailBlend, alongTail);
      const tailLateralDist = Math.abs(x - tailP[0]);
      const tailWidthLimit = halfW * 0.36;
      const tailXGate = 1 - smoothstep(tailWidthLimit * 0.72, tailWidthLimit, tailLateralDist);
      const isTailWeight = tailMaskRaw * tailXGate;

      // Rigid skull + face + lower jaw + downward-hooked beak zone
      const headLatDist = Math.abs(x - headP[0]);
      const inHeadCorridorX =
        (1 - smoothstep(headCorridorInner, headCorridorOuter, headLatDist)) *
        smoothstep(neckMinZForHead - headTrans, neckMinZForHead + headTrans, z);

      const alongHead = dotAlong(x, y, z, headMid[0], headMid[1], headMid[2], headDir[0], headDir[1], headDir[2]);
      const inUpperFaceOrCrown = smoothstep(-headTrans, headTrans, alongHead);

      // As Z moves forward of the head center into the beak, allow the envelope to drop
      // downward to catch the entire lower mandible and hooked beak tip without touching the chest.
      const frontT = smoothstep(Math.min(neckP[2], headP[2]), headP[2] + depthZ * 0.05, z);
      const lowerJawY = neckRefY - heightY * (0.04 + 0.28 * frontT);
      const inFrontBeak =
        smoothstep(beakCutZ - headTrans, beakCutZ + headTrans, z) *
        smoothstep(lowerJawY - headTrans, lowerJawY + headTrans, y);

      const headZone = Math.max(inUpperFaceOrCrown, inFrontBeak) * inHeadCorridorX * (1 - isTailWeight);

      const expectedWingY = wS[1] + Math.max(0, alongWing) * wDir[1];
      const distBelowWing = expectedWingY - y;
      let bellyShield = 0;
      if (protectFactor > 0.01 && distBelowWing > 0.0) {
        const insideX = 1 - smoothstep(avgShoulderHalfX * 0.6, protectHalfX + 0.05, absRelX);
        const belowFactor = smoothstep(0.0, protectHalfY * 0.52 + 0.03, distBelowWing);
        bellyShield = insideX * belowFactor * protectFactor;
      }

      let wingBlend = smoothstep(-wingBlendWidth, wingBlendWidth, alongWing);
      wingBlend *= (1 - isTailWeight) * (1 - bellyShield) * (1 - headZone);

      const elbowBlend = smoothstep(elbowD - wingBlendWidth, elbowD + wingBlendWidth, alongWing);
      const tipBlend = smoothstep(tipD - wingBlendWidth, tipD + wingBlendWidth, alongWing);

      const alongNeck = dotAlong(x, y, z, neckP[0], neckP[1], neckP[2], neckDir[0], neckDir[1], neckDir[2]);
      const bodyMask = Math.max(0, 1 - wingBlend - isTailWeight);
      const neckMask = smoothstep(-neckBlend, neckBlend, alongNeck);

      const wTail = isTailWeight;
      const wHead = bodyMask * headZone;
      const wNeck = bodyMask * Math.max(0, neckMask - headZone);
      const wSpine = bodyMask * Math.max(0, 1 - Math.max(neckMask, headZone));

      const wShoulder = wingBlend * (1 - elbowBlend);
      const wElbow = wingBlend * elbowBlend * (1 - tipBlend);
      const wTip = wingBlend * tipBlend;

      // Hard-lock rigid head & beak vertices so eyes, cheeks and hooked beak turn together
      if (headZone > 0.72 && isTailWeight < 0.05 && wingBlend < 0.05) {
        skinIndices[i * 4] = 3;
        skinWeights[i * 4] = 1;
        continue;
      }

      if (config.tailRigid && wTail > 0.88 && wingBlend < 0.08) {
        skinIndices[i * 4] = 4;
        skinWeights[i * 4] = 1;
        continue;
      }

      const candidates: [number, number][] = [
        [1, wSpine],
        [2, wNeck],
        [3, wHead],
        [4, wTail],
        [shoulderIdx, wShoulder],
        [elbowIdx, wElbow],
        [tipIdx, wTip],
      ];

      candidates.sort((a, b) => b[1] - a[1]);
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += Math.max(0, candidates[k][1]);

      if (sum < 0.0001) {
        skinIndices[i * 4] = 1;
        skinWeights[i * 4] = 1;
      } else {
        for (let k = 0; k < 4; k++) {
          skinIndices[i * 4 + k] = candidates[k][0];
          skinWeights[i * 4 + k] = Math.max(0, candidates[k][1]) / sum;
        }
      }
    }

    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

    const mat = sm.material;
    const matList = Array.isArray(mat) ? mat : [mat];
    for (const m of matList) {
      if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        (m as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
      }
    }

    const skinned = new THREE.SkinnedMesh(geo, mat);
    skinned.name = sm.name;
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.frustumCulled = false;
    skinned.bind(skeleton);
    group.add(skinned);
  }

  return {
    group,
    bones: boneList,
    boneWorldPositions: wp,
    restTransforms,
    stats: {
      meshes: sourceMeshes.length,
      vertices: totalVertices,
      triangles: Math.round(totalTriangles),
      bonesCount: boneList.length,
    },
    dispose: () => {
      for (const g of disposedGeos) g.dispose();
    },
  };
}

export interface JointMarkersController {
  group: THREE.Group;
  hitMeshes: THREE.Mesh[];
  markerByName: Map<JointName, THREE.Mesh>;
  setSelected: (name: JointName | null) => void;
  syncFromBones: () => void;
  syncLinesFromMarkers: () => void;
  dispose: () => void;
}

const BIRD_EDGES: [JointName, JointName][] = [
  ['Spine', 'Neck'],
  ['Neck', 'Head'],
  ['Spine', 'Tail'],
  ['Spine', 'WingL_Shoulder'],
  ['WingL_Shoulder', 'WingL_Elbow'],
  ['WingL_Elbow', 'WingL_Tip'],
  ['Spine', 'WingR_Shoulder'],
  ['WingR_Shoulder', 'WingR_Elbow'],
  ['WingR_Elbow', 'WingR_Tip'],
];

const AMPHIBIAN_EDGES: [JointName, JointName][] = [
  ['Spine', 'Head'],
  ['Spine', 'Tail'],
  ['Spine', 'ArmL_Shoulder'],
  ['ArmL_Shoulder', 'ArmL_Elbow'],
  ['ArmL_Elbow', 'ArmL_Hand'],
  ['Spine', 'ArmR_Shoulder'],
  ['ArmR_Shoulder', 'ArmR_Elbow'],
  ['ArmR_Elbow', 'ArmR_Hand'],
  ['Spine', 'LegL_Hip'],
  ['LegL_Hip', 'LegL_Knee'],
  ['LegL_Knee', 'LegL_Foot'],
  ['Spine', 'LegR_Hip'],
  ['LegR_Hip', 'LegR_Knee'],
  ['LegR_Knee', 'LegR_Foot'],
];

const QUADRUPED_EDGES: [JointName, JointName][] = [
  ['Spine', 'Neck'],
  ['Neck', 'Head'],
  ['Spine', 'Tail'],
  ['Spine', 'ArmL_Shoulder'],
  ['ArmL_Shoulder', 'ArmL_Elbow'],
  ['ArmL_Elbow', 'ArmL_Hand'],
  ['Spine', 'ArmR_Shoulder'],
  ['ArmR_Shoulder', 'ArmR_Elbow'],
  ['ArmR_Elbow', 'ArmR_Hand'],
  ['Spine', 'LegL_Hip'],
  ['LegL_Hip', 'LegL_Knee'],
  ['LegL_Knee', 'LegL_Foot'],
  ['Spine', 'LegR_Hip'],
  ['LegR_Hip', 'LegR_Knee'],
  ['LegR_Knee', 'LegR_Foot'],
];

const SERPENT_EDGES: [JointName, JointName][] = [
  ['Head', 'Spine1'],
  ['Spine1', 'Spine2'],
  ['Spine2', 'Spine3'],
  ['Spine3', 'Spine4'],
  ['Spine4', 'Tail1'],
  ['Tail1', 'Tail2'],
];

const AQUATIC_EDGES: [JointName, JointName][] = [
  ['Head', 'Spine'],
  ['Spine', 'Tail1'],
  ['Tail1', 'Tail2'],
  ['Tail2', 'TailFin'],
  ['Spine', 'FinL'],
  ['Spine', 'FinR'],
  ['Spine', 'DorsalFin'],
];

/**
 * Interactive color-coded joint spheres + crisp connecting bone lines for all 5 rig archetypes.
 */
export function createJointMarkers(
  rootObj: THREE.Object3D,
  rigType: RigArchetype = 'ave',
): JointMarkersController {
  const markersGroup = new THREE.Group();
  markersGroup.name = '__JointMarkersHelper';

  const sphereGeo = new THREE.SphereGeometry(0.082, 16, 12);
  const ringGeo = new THREE.RingGeometry(0.115, 0.145, 24);
  const materials: THREE.Material[] = [];

  const getColor = (name: string): number => {
    if (name.startsWith('Wing') || name.startsWith('Arm') || name === 'FinL' || name === 'FinR') return 0x0284c7;
    if (name.startsWith('Leg')) return 0x7c3aed;
    if (name.startsWith('Tail') || name === 'DorsalFin') return 0x059669;
    if (name === 'Neck' || name === 'Head') return 0xd97706;
    return 0xc81e1e;
  };

  const markerByName = new Map<JointName, THREE.Mesh>();
  const boneByName = new Map<JointName, THREE.Object3D>();
  const hitMeshes: THREE.Mesh[] = [];
  const matCache = new Map<number, THREE.MeshBasicMaterial>();

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    depthTest: false,
    transparent: true,
    opacity: 0.96,
  });
  materials.push(ringMat);
  const selectionRing = new THREE.Mesh(ringGeo, ringMat);
  selectionRing.renderOrder = 1002;
  selectionRing.visible = false;
  markersGroup.add(selectionRing);

  rootObj.traverse((obj) => {
    if (!(obj as THREE.Bone).isBone) return;
    if (obj.name === 'Root') return;
    const name = obj.name as JointName;
    const hex = getColor(name);
    let mat = matCache.get(hex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        color: hex,
        depthTest: false,
        transparent: true,
        opacity: 0.94,
      });
      matCache.set(hex, mat);
      materials.push(mat);
    }
    const marker = new THREE.Mesh(sphereGeo, mat);
    marker.name = `Marker_${name}`;
    marker.userData.jointName = name;
    marker.renderOrder = 1001;
    const baseScale =
      name === 'Spine' || name === 'Spine2'
        ? 1.25
        : name.includes('Tip') || name.includes('Hand') || name.includes('Foot') || name === 'TailFin'
          ? 0.9
          : 1.04;
    marker.userData.baseScale = baseScale;
    marker.scale.setScalar(baseScale);

    markersGroup.add(marker);
    markerByName.set(name, marker);
    boneByName.set(name, obj);
    hitMeshes.push(marker);
  });

  const edges: [JointName, JointName][] =
    rigType === 'anfibio'
      ? AMPHIBIAN_EDGES
      : rigType === 'quadrupede'
        ? QUADRUPED_EDGES
        : rigType === 'serpente'
          ? (() => {
              // Derive serpent chain edges dynamically from live bone hierarchy (supports 5..30 joints!)
              const dyn: [JointName, JointName][] = [];
              boneByName.forEach((bone, name) => {
                if (bone.parent && (bone.parent as THREE.Bone).isBone && bone.parent.name !== 'Root') {
                  dyn.push([bone.parent.name as JointName, name]);
                }
              });
              return dyn.length > 0 ? dyn : SERPENT_EDGES;
            })()
          : rigType === 'aquatico'
            ? AQUATIC_EDGES
            : BIRD_EDGES;
  const linePositions = new Float32Array(edges.length * 2 * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color: 0x0f172a,
    depthTest: false,
    transparent: true,
    opacity: 0.85,
  });
  materials.push(lineMat);
  const lines = new THREE.LineSegments(lineGeo, lineMat);
  lines.renderOrder = 1000;
  markersGroup.add(lines);

  let selectedName: JointName | null = null;
  const tmpPos = new THREE.Vector3();

  const syncLinesFromMarkers = () => {
    const posAttr = lineGeo.attributes.position as THREE.BufferAttribute;
    let idx = 0;
    for (const [a, b] of edges) {
      const mA = markerByName.get(a);
      const mB = markerByName.get(b);
      if (mA && mB) {
        posAttr.setXYZ(idx++, mA.position.x, mA.position.y, mA.position.z);
        posAttr.setXYZ(idx++, mB.position.x, mB.position.y, mB.position.z);
      } else {
        posAttr.setXYZ(idx++, 0, 0, 0);
        posAttr.setXYZ(idx++, 0, 0, 0);
      }
    }
    posAttr.needsUpdate = true;

    if (selectedName) {
      const m = markerByName.get(selectedName);
      if (m) selectionRing.position.copy(m.position);
    }
  };

  const syncFromBones = () => {
    markerByName.forEach((marker, name) => {
      const bone = boneByName.get(name);
      if (bone) {
        bone.getWorldPosition(tmpPos);
        marker.position.copy(tmpPos);
      }
    });
    syncLinesFromMarkers();
  };

  const setSelected = (name: JointName | null) => {
    selectedName = name;
    markerByName.forEach((marker, key) => {
      const base = (marker.userData.baseScale as number) || 1;
      marker.scale.setScalar(key === name ? base * 1.28 : base);
    });
    if (name && markerByName.has(name)) {
      const m = markerByName.get(name)!;
      selectionRing.position.copy(m.position);
      selectionRing.visible = true;
    } else {
      selectionRing.visible = false;
    }
  };

  syncFromBones();

  return {
    group: markersGroup,
    hitMeshes,
    markerByName,
    setSelected,
    syncFromBones,
    syncLinesFromMarkers,
    dispose: () => {
      sphereGeo.dispose();
      ringGeo.dispose();
      lineGeo.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
