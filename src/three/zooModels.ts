import * as THREE from 'three';
import { ZooAnimalId } from '../types';
import { RestTransformMap } from './animations';

export interface ProceduralZooModelResult {
  group: THREE.Group;
  boneList: THREE.Bone[];
  restTransforms: RestTransformMap;
  stats: { meshes: number; vertices: number; triangles: number };
  dispose: () => void;
}

interface QuadrupedProfile {
  bodyColor: number;
  bellyColor: number;
  accentColor: number;
  roughness: number;
  bodyScale: [number, number, number];
  legLen: number;
  legRad: number;
  neckLen: number;
  neckAngle: number;
  headScale: [number, number, number];
  snoutLen: number;
  tailLen: number;
  tailThick: number;
  earSize: number;
  hasMane?: boolean;
  hasSpots?: boolean;
  hasTrunk?: boolean;
  hasArmor?: boolean;
  hasDarkSocks?: boolean;
  overallScale: number;
}

const QUADRUPED_PROFILES: Record<string, QuadrupedProfile> = {
  lobo_guara: {
    bodyColor: 0xc2692b,
    bellyColor: 0xdca56c,
    accentColor: 0x1b1917,
    roughness: 0.88,
    bodyScale: [0.42, 0.42, 0.92],
    legLen: 0.95,
    legRad: 0.068,
    neckLen: 0.46,
    neckAngle: -0.58,
    headScale: [0.22, 0.2, 0.3],
    snoutLen: 0.26,
    tailLen: 0.62,
    tailThick: 0.085,
    earSize: 0.14,
    hasDarkSocks: true,
    overallScale: 1.05,
  },
  onca_pintada: {
    bodyColor: 0xd99b2c,
    bellyColor: 0xefe1be,
    accentColor: 0x261a10,
    roughness: 0.8,
    bodyScale: [0.48, 0.46, 0.96],
    legLen: 0.64,
    legRad: 0.095,
    neckLen: 0.34,
    neckAngle: -0.35,
    headScale: [0.28, 0.24, 0.3],
    snoutLen: 0.16,
    tailLen: 0.82,
    tailThick: 0.07,
    earSize: 0.075,
    hasSpots: true,
    overallScale: 1.15,
  },
  capivara: {
    bodyColor: 0x7b563b,
    bellyColor: 0x9b7655,
    accentColor: 0x3b2a1e,
    roughness: 0.92,
    bodyScale: [0.56, 0.52, 0.92],
    legLen: 0.42,
    legRad: 0.095,
    neckLen: 0.24,
    neckAngle: -0.22,
    headScale: [0.28, 0.26, 0.38],
    snoutLen: 0.18,
    tailLen: 0.16,
    tailThick: 0.06,
    earSize: 0.06,
    overallScale: 1.25,
  },
  elefante: {
    bodyColor: 0x73777c,
    bellyColor: 0x62666b,
    accentColor: 0xf1ece0,
    roughness: 0.95,
    bodyScale: [0.76, 0.72, 1.02],
    legLen: 0.88,
    legRad: 0.18,
    neckLen: 0.3,
    neckAngle: -0.2,
    headScale: [0.44, 0.42, 0.42],
    snoutLen: 0.14,
    tailLen: 0.65,
    tailThick: 0.045,
    earSize: 0.38,
    hasTrunk: true,
    overallScale: 1.0,
  },
  girafa: {
    bodyColor: 0xe3b659,
    bellyColor: 0xf4e8c9,
    accentColor: 0x7a4a1e,
    roughness: 0.86,
    bodyScale: [0.46, 0.5, 0.88],
    legLen: 1.22,
    legRad: 0.075,
    neckLen: 1.28,
    neckAngle: -1.16,
    headScale: [0.2, 0.2, 0.32],
    snoutLen: 0.2,
    tailLen: 0.62,
    tailThick: 0.045,
    earSize: 0.09,
    hasSpots: true,
    overallScale: 0.86,
  },
  leao: {
    bodyColor: 0xc99c58,
    bellyColor: 0xe6cfa4,
    accentColor: 0x5c3618,
    roughness: 0.84,
    bodyScale: [0.5, 0.48, 1.0],
    legLen: 0.74,
    legRad: 0.105,
    neckLen: 0.38,
    neckAngle: -0.4,
    headScale: [0.3, 0.28, 0.32],
    snoutLen: 0.18,
    tailLen: 0.9,
    tailThick: 0.055,
    earSize: 0.085,
    hasMane: true,
    overallScale: 1.08,
  },
  jacare: {
    bodyColor: 0x3f5434,
    bellyColor: 0x9aa173,
    accentColor: 0x263320,
    roughness: 0.78,
    bodyScale: [0.52, 0.26, 1.18],
    legLen: 0.3,
    legRad: 0.085,
    neckLen: 0.34,
    neckAngle: -0.05,
    headScale: [0.3, 0.16, 0.42],
    snoutLen: 0.58,
    tailLen: 1.28,
    tailThick: 0.16,
    earSize: 0.0,
    hasArmor: true,
    overallScale: 1.05,
  },
};

function finalizeStats(
  root: THREE.Group,
  boneList: THREE.Bone[],
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[],
): ProceduralZooModelResult {
  const restTransforms: RestTransformMap = new Map();
  for (const b of boneList) {
    restTransforms.set(b.name, {
      position: b.position.clone(),
      quaternion: b.quaternion.clone(),
    });
  }

  let meshes = 0;
  let vertices = 0;
  let triangles = 0;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      meshes++;
      const pos = m.geometry.attributes.position;
      if (pos) vertices += pos.count;
      if (m.geometry.index) triangles += m.geometry.index.count / 3;
      else if (pos) triangles += pos.count / 3;
    }
  });

  return {
    group: root,
    boneList,
    restTransforms,
    stats: { meshes, vertices, triangles: Math.round(triangles) },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

/** Builds a recognizable sculpted quadruped preview on the 17-bone rig (mammals & Jacaré) */
export function createProceduralQuadruped(animalId: ZooAnimalId): ProceduralZooModelResult {
  const p = QUADRUPED_PROFILES[animalId] ?? QUADRUPED_PROFILES.onca_pintada;
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const matBody = trackMat(
    new THREE.MeshStandardMaterial({ color: p.bodyColor, roughness: p.roughness, metalness: 0.02 }),
  );
  const matBelly = trackMat(
    new THREE.MeshStandardMaterial({ color: p.bellyColor, roughness: 0.9, metalness: 0.0 }),
  );
  const matAccent = trackMat(
    new THREE.MeshStandardMaterial({ color: p.accentColor, roughness: 0.72, metalness: 0.04 }),
  );
  const matEye = trackMat(
    new THREE.MeshPhysicalMaterial({ color: 0x111216, roughness: 0.08, clearcoat: 1.0 }),
  );
  const matNose = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e1c1a, roughness: 0.42, metalness: 0.05 }),
  );

  // Compute Root height so feet sit right on studio floor ring (y = -1.62)
  const hipOffsetY = p.bodyScale[1] * 0.25;
  const totalLegDrop = hipOffsetY + p.legLen;
  const floorLocalY = -1.6 / p.overallScale + totalLegDrop;

  const root = new THREE.Group();
  root.name = `${animalId}_Modelo`;
  root.scale.setScalar(p.overallScale);

  const Root = new THREE.Bone();
  Root.name = 'Root';
  Root.position.set(0, floorLocalY, 0);
  root.add(Root);

  const Spine = new THREE.Bone();
  Spine.name = 'Spine';
  Spine.position.set(0, 0, 0);
  Root.add(Spine);

  const neckZ = Math.cos(p.neckAngle) * p.neckLen;
  const neckY = -Math.sin(p.neckAngle) * p.neckLen;

  const Neck = new THREE.Bone();
  Neck.name = 'Neck';
  Neck.position.set(0, p.bodyScale[1] * 0.22, p.bodyScale[2] * 0.62);
  Spine.add(Neck);

  const Head = new THREE.Bone();
  Head.name = 'Head';
  Head.position.set(0, neckY * 0.85, neckZ * 0.85);
  Neck.add(Head);

  const Tail = new THREE.Bone();
  Tail.name = 'Tail';
  Tail.position.set(0, p.bodyScale[1] * 0.14, -p.bodyScale[2] * 0.78);
  Spine.add(Tail);

  const frontX = p.bodyScale[0] * (animalId === 'jacare' ? 0.92 : 0.68);
  const frontZ = p.bodyScale[2] * 0.52;
  const backZ = -p.bodyScale[2] * 0.52;
  const upperLen = p.legLen * 0.52;
  const lowerLen = p.legLen * 0.48;

  const makeLimb = (
    prefix: 'Arm' | 'Leg',
    side: 'L' | 'R',
    xSign: 1 | -1,
    zPos: number,
  ) => {
    const b1 = new THREE.Bone();
    b1.name = prefix === 'Arm' ? `Arm${side}_Shoulder` : `Leg${side}_Hip`;
    b1.position.set(xSign * frontX, -hipOffsetY, zPos);
    Spine.add(b1);

    const b2 = new THREE.Bone();
    b2.name = prefix === 'Arm' ? `Arm${side}_Elbow` : `Leg${side}_Knee`;
    b2.position.set(0, -upperLen, 0);
    b1.add(b2);

    const b3 = new THREE.Bone();
    b3.name = prefix === 'Arm' ? `Arm${side}_Hand` : `Leg${side}_Foot`;
    b3.position.set(0, -lowerLen, animalId === 'jacare' ? 0.08 : 0.02);
    b2.add(b3);

    return [b1, b2, b3] as const;
  };

  const [ArmL_Shoulder, ArmL_Elbow, ArmL_Hand] = makeLimb('Arm', 'L', 1, frontZ);
  const [ArmR_Shoulder, ArmR_Elbow, ArmR_Hand] = makeLimb('Arm', 'R', -1, frontZ);
  const [LegL_Hip, LegL_Knee, LegL_Foot] = makeLimb('Leg', 'L', 1, backZ);
  const [LegR_Hip, LegR_Knee, LegR_Foot] = makeLimb('Leg', 'R', -1, backZ);

  // --- TORSO ---
  const torsoGeo = trackGeo(new THREE.SphereGeometry(1, 24, 18));
  torsoGeo.scale(p.bodyScale[0], p.bodyScale[1], p.bodyScale[2]);
  const torso = new THREE.Mesh(torsoGeo, matBody);
  torso.castShadow = true;
  torso.receiveShadow = true;
  Spine.add(torso);

  const bellyGeo = trackGeo(new THREE.SphereGeometry(0.92, 18, 12));
  bellyGeo.scale(p.bodyScale[0] * 0.86, p.bodyScale[1] * 0.56, p.bodyScale[2] * 0.85);
  const belly = new THREE.Mesh(bellyGeo, matBelly);
  belly.position.set(0, -p.bodyScale[1] * 0.34, 0);
  Spine.add(belly);

  // Species markings on torso
  if (p.hasSpots) {
    const spotGeo = trackGeo(new THREE.SphereGeometry(animalId === 'girafa' ? 0.13 : 0.068, 10, 8));
    spotGeo.scale(0.35, 1.0, 1.05);
    const spotOffsets: [number, number, number][] = [
      [1, 0.18, 0.34], [1, -0.02, 0.0], [1, 0.2, -0.3], [1, 0.04, -0.52], [1, 0.26, 0.08],
      [-1, 0.18, 0.34], [-1, -0.02, 0.0], [-1, 0.2, -0.3], [-1, 0.04, -0.52], [-1, 0.26, 0.08],
    ];
    for (const [sx, sy, sz] of spotOffsets) {
      const s = new THREE.Mesh(spotGeo, matAccent);
      s.position.set(sx * p.bodyScale[0] * 0.9, sy * p.bodyScale[1] * 2, sz * p.bodyScale[2]);
      Spine.add(s);
    }
  }

  if (p.hasArmor) {
    const ridgeGeo = trackGeo(new THREE.ConeGeometry(0.055, 0.12, 5));
    for (let r = -3; r <= 3; r++) {
      const ridge = new THREE.Mesh(ridgeGeo, matAccent);
      ridge.position.set(0, p.bodyScale[1] * 0.95, r * 0.26);
      Spine.add(ridge);
    }
  }

  // Maned wolf dark dorsal crest
  if (animalId === 'lobo_guara') {
    const crestGeo = trackGeo(new THREE.CapsuleGeometry(0.065, 0.45, 5, 8));
    crestGeo.rotateX(Math.PI / 2);
    const crest = new THREE.Mesh(crestGeo, matAccent);
    crest.position.set(0, p.bodyScale[1] * 0.9, p.bodyScale[2] * 0.25);
    Spine.add(crest);
  }

  // --- NECK ---
  const neckGeo = trackGeo(
    new THREE.CylinderGeometry(p.headScale[0] * 0.62, p.headScale[0] * 0.88, p.neckLen, 14),
  );
  const neckMesh = new THREE.Mesh(neckGeo, matBody);
  neckMesh.position.set(0, neckY * 0.42, neckZ * 0.42);
  neckMesh.rotation.x = Math.PI / 2 + p.neckAngle;
  neckMesh.castShadow = true;
  Neck.add(neckMesh);

  if (p.hasMane) {
    const maneGeo = trackGeo(new THREE.SphereGeometry(p.headScale[0] * 1.48, 16, 14));
    maneGeo.scale(0.95, 1.08, 0.88);
    const mane = new THREE.Mesh(maneGeo, matAccent);
    mane.position.set(0, neckY * 0.72, neckZ * 0.72);
    mane.castShadow = true;
    Neck.add(mane);
  }

  if (animalId === 'girafa') {
    const gSpotGeo = trackGeo(new THREE.SphereGeometry(0.09, 8, 6));
    for (let i = 1; i <= 4; i++) {
      const f = i / 5;
      const s = new THREE.Mesh(gSpotGeo, matAccent);
      s.position.set((i % 2 === 0 ? 1 : -1) * 0.1, neckY * f, neckZ * f);
      Neck.add(s);
    }
  }

  // --- HEAD ---
  const headGeo = trackGeo(new THREE.SphereGeometry(1, 18, 14));
  headGeo.scale(...p.headScale);
  const headMesh = new THREE.Mesh(headGeo, matBody);
  headMesh.position.set(0, 0, p.headScale[2] * 0.4);
  headMesh.castShadow = true;
  Head.add(headMesh);

  if (p.snoutLen > 0.05) {
    const snoutGeo = trackGeo(
      new THREE.BoxGeometry(
        p.headScale[0] * (animalId === 'jacare' ? 1.15 : 0.92),
        p.headScale[1] * (animalId === 'jacare' ? 0.72 : 0.88),
        p.snoutLen,
      ),
    );
    const snout = new THREE.Mesh(snoutGeo, animalId === 'lobo_guara' ? matAccent : matBody);
    snout.position.set(0, -p.headScale[1] * 0.18, p.headScale[2] * 0.95 + p.snoutLen * 0.35);
    snout.castShadow = true;
    Head.add(snout);

    const noseGeo = trackGeo(new THREE.SphereGeometry(animalId === 'jacare' ? 0.04 : 0.06, 10, 8));
    const nose = new THREE.Mesh(noseGeo, matNose);
    nose.position.set(0, -p.headScale[1] * 0.06, p.headScale[2] * 0.95 + p.snoutLen * 0.82);
    Head.add(nose);
  }

  // Elephant trunk + tusks
  if (p.hasTrunk) {
    const trunkGeo = trackGeo(new THREE.CapsuleGeometry(0.11, 0.72, 6, 12));
    const trunk = new THREE.Mesh(trunkGeo, matBody);
    trunk.position.set(0, -0.34, p.headScale[2] * 1.12);
    trunk.rotation.x = 0.25;
    trunk.castShadow = true;
    Head.add(trunk);

    const tuskGeo = trackGeo(new THREE.ConeGeometry(0.048, 0.44, 10));
    tuskGeo.rotateX(Math.PI * 0.38);
    for (const side of [-1, 1]) {
      const tusk = new THREE.Mesh(tuskGeo, matAccent);
      tusk.position.set(side * 0.2, -0.16, p.headScale[2] * 1.24);
      tusk.rotation.y = side * -0.14;
      Head.add(tusk);
    }
  }

  // Giraffe ossicones (horns)
  if (animalId === 'girafa') {
    const hornGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.032, 0.18, 8));
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(hornGeo, matAccent);
      horn.position.set(side * 0.08, p.headScale[1] * 1.15, p.headScale[2] * 0.18);
      Head.add(horn);
    }
  }

  // Eyes
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.038, 10, 8));
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, matEye);
    eye.position.set(
      side * p.headScale[0] * 0.78,
      p.headScale[1] * 0.32,
      p.headScale[2] * 0.78,
    );
    Head.add(eye);
  }

  // Ears
  if (p.earSize > 0.01) {
    const earGeo =
      animalId === 'elefante'
        ? trackGeo(new THREE.SphereGeometry(p.earSize, 14, 10))
        : trackGeo(new THREE.ConeGeometry(p.earSize * 0.56, p.earSize * 1.5, 8));
    if (animalId === 'elefante') earGeo.scale(0.18, 1.0, 0.85);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, matBody);
      ear.position.set(
        side * p.headScale[0] * (animalId === 'elefante' ? 1.1 : 0.72),
        p.headScale[1] * (animalId === 'elefante' ? 0.15 : 1.05),
        animalId === 'elefante' ? -0.04 : 0.04,
      );
      if (animalId !== 'elefante') ear.rotation.z = -side * 0.25;
      else ear.rotation.y = side * 0.45;
      ear.castShadow = true;
      Head.add(ear);
    }
  }

  // --- TAIL ---
  const tailGeo = trackGeo(new THREE.ConeGeometry(p.tailThick, p.tailLen, 10));
  tailGeo.rotateX(-Math.PI * 0.56);
  const tailMesh = new THREE.Mesh(
    tailGeo,
    animalId === 'lobo_guara' ? matBelly : matBody,
  );
  tailMesh.position.set(0, -p.tailLen * 0.16, -p.tailLen * 0.48);
  tailMesh.castShadow = true;
  Tail.add(tailMesh);

  if (p.hasMane) {
    const tuftGeo = trackGeo(new THREE.SphereGeometry(0.095, 10, 8));
    const tuft = new THREE.Mesh(tuftGeo, matAccent);
    tuft.position.set(0, -p.tailLen * 0.28, -p.tailLen * 0.92);
    Tail.add(tuft);
  }

  // --- LIMBS ---
  const upperGeo = trackGeo(new THREE.CapsuleGeometry(p.legRad, upperLen * 0.72, 6, 10));
  const lowerGeo = trackGeo(new THREE.CapsuleGeometry(p.legRad * 0.86, lowerLen * 0.72, 6, 10));
  const pawGeo = trackGeo(new THREE.SphereGeometry(p.legRad * 1.18, 10, 8));
  pawGeo.scale(1.05, 0.55, 1.35);

  const dressLimb = (b1: THREE.Bone, b2: THREE.Bone, b3: THREE.Bone) => {
    const upper = new THREE.Mesh(upperGeo, matBody);
    upper.position.set(0, -upperLen * 0.5, 0);
    upper.castShadow = true;
    b1.add(upper);

    const lower = new THREE.Mesh(lowerGeo, p.hasDarkSocks ? matAccent : matBody);
    lower.position.set(0, -lowerLen * 0.5, 0);
    lower.castShadow = true;
    b2.add(lower);

    const paw = new THREE.Mesh(pawGeo, p.hasDarkSocks ? matAccent : matBody);
    paw.position.set(0, 0.01, 0.04);
    paw.castShadow = true;
    b3.add(paw);
  };

  dressLimb(ArmL_Shoulder, ArmL_Elbow, ArmL_Hand);
  dressLimb(ArmR_Shoulder, ArmR_Elbow, ArmR_Hand);
  dressLimb(LegL_Hip, LegL_Knee, LegL_Foot);
  dressLimb(LegR_Hip, LegR_Knee, LegR_Foot);

  const boneList = [
    Root, Spine, Neck, Head, Tail,
    ArmL_Shoulder, ArmL_Elbow, ArmL_Hand,
    ArmR_Shoulder, ArmR_Elbow, ArmR_Hand,
    LegL_Hip, LegL_Knee, LegL_Foot,
    LegR_Hip, LegR_Knee, LegR_Foot,
  ];

  return finalizeStats(root, boneList, geometries, materials);
}

/** Builds a seamless continuous Sucuri (Green Anaconda) SkinnedMesh on a smooth 17-bone chain */
export function createProceduralSerpent(): ProceduralZooModelResult {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const matBody = trackMat(
    new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.42,
      clearcoat: 0.42,
      clearcoatRoughness: 0.28,
    }),
  );
  const matHead = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x45582e,
      roughness: 0.4,
      clearcoat: 0.45,
      clearcoatRoughness: 0.28,
    }),
  );
  const matEye = trackMat(
    new THREE.MeshPhysicalMaterial({ color: 0xd19c2a, roughness: 0.14, clearcoat: 1.0 }),
  );
  const matNostril = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x161b10, roughness: 0.7 }),
  );

  // Build smooth 16-joint chain (+ Root = 17 bones total) ordered Head -> Tail2
  const chainNames: string[] = ['Head'];
  for (let i = 1; i <= 13; i++) chainNames.push(`Spine${i}`);
  chainNames.push('Tail1', 'Tail2');

  const count = chainNames.length; // 16
  const totalLen = 4.6;
  const maxZ = 1.95;
  const segZ = totalLen / (count - 1);
  const worldPositions: [number, number, number][] = [];
  for (let i = 0; i < count; i++) {
    worldPositions.push([0, 0, maxZ - i * segZ]);
  }

  const root = new THREE.Group();
  root.name = 'Sucuri_Modelo';

  const Root = new THREE.Bone();
  Root.name = 'Root';
  Root.position.set(0, -1.42, 0);
  root.add(Root);

  const midIdx = Math.floor(count / 2); // index 8 -> Spine8
  const bonesByName = new Map<string, THREE.Bone>();

  const mkRelative = (name: string, idx: number, parent: THREE.Bone, parentPos: [number, number, number]) => {
    const b = new THREE.Bone();
    b.name = name;
    const wp = worldPositions[idx];
    b.position.set(wp[0] - parentPos[0], wp[1] - parentPos[1], wp[2] - parentPos[2]);
    parent.add(b);
    bonesByName.set(name, b);
    return b;
  };

  const midBone = mkRelative(chainNames[midIdx], midIdx, Root, [0, 0, 0]);

  // Forward chain: midIdx - 1 -> ... -> 0 (Head)
  let prevB = midBone;
  let prevIdx = midIdx;
  for (let i = midIdx - 1; i >= 0; i--) {
    prevB = mkRelative(chainNames[i], i, prevB, worldPositions[prevIdx]);
    prevIdx = i;
  }

  // Backward chain: midIdx + 1 -> ... -> count - 1 (Tail2)
  prevB = midBone;
  prevIdx = midIdx;
  for (let i = midIdx + 1; i < count; i++) {
    prevB = mkRelative(chainNames[i], i, prevB, worldPositions[prevIdx]);
    prevIdx = i;
  }

  const boneList: THREE.Bone[] = [Root, ...chainNames.map((n) => bonesByName.get(n)!)];
  root.updateMatrixWorld(true);

  // Build ONE continuous tapered organic tube SkinnedMesh (84 rings x 18 sides)
  const rings = 84;
  const radial = 18;
  const bodyZStart = maxZ + 0.08;
  const bodyZEnd = maxZ - totalLen - 0.14;
  const vertCount = (rings + 1) * (radial + 1);

  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const skinIndices = new Uint16Array(vertCount * 4);
  const skinWeights = new Float32Array(vertCount * 4);
  const indices: number[] = [];

  const colOlive = new THREE.Color(0x45582e);
  const colBelly = new THREE.Color(0x8e8d58);
  const colSpot = new THREE.Color(0x181f11);
  const colTmp = new THREE.Color();

  // Continuous radius profile from neck through stout mid-body tapering smoothly to tail tip
  const radiusAt = (t: number): number => {
    if (t < 0.08) return 0.115 + (t / 0.08) * 0.04;
    if (t < 0.45) return 0.155 + Math.sin(((t - 0.08) / 0.37) * Math.PI * 0.5) * 0.045;
    const u = (t - 0.45) / 0.55;
    return Math.max(0.012, 0.2 * Math.pow(1 - u, 1.18));
  };

  let vIdx = 0;
  for (let r = 0; r <= rings; r++) {
    const t = r / rings; // 0 = neck/head, 1 = tail tip
    const z = bodyZStart + (bodyZEnd - bodyZStart) * t;
    const rad = radiusAt(t);

    // Map z continuously onto the ordered bone chain (index 0..count-1)
    const chainF = Math.max(0, Math.min(count - 1.0001, ((maxZ - z) / totalLen) * (count - 1)));
    const i0 = Math.floor(chainF);
    const i1 = Math.min(count - 1, i0 + 1);
    const frac = chainF - i0;
    const w0 = Math.cos(frac * Math.PI * 0.5) ** 2;
    const w1 = 1 - w0;
    // Bone indices in boneList (+1 because Root is index 0)
    const b0 = i0 + 1;
    const b1 = i1 + 1;

    for (let s = 0; s <= radial; s++) {
      const a = (s / radial) * Math.PI * 2;
      const cx = Math.cos(a) * rad * 1.04;
      const cy = Math.sin(a) * rad * 0.92;
      positions[vIdx * 3] = cx;
      positions[vIdx * 3 + 1] = cy;
      positions[vIdx * 3 + 2] = z;

      // Paint natural olive-green scales, pale belly, and alternating dark dorsal oval blotches
      const sinA = Math.sin(a);
      const bellyMix = Math.max(0, Math.min(1, (-sinA - 0.15) / 0.65));
      colTmp.copy(colOlive).lerp(colBelly, bellyMix);

      if (sinA > 0.05) {
        const wave = Math.sin(t * Math.PI * 19.0 + Math.cos(a) * 1.4);
        const sideWave = Math.sin(t * Math.PI * 19.0 + 1.6) * Math.abs(Math.cos(a));
        const spotStrength = Math.max(
          Math.max(0, wave - 0.42) * 1.8 * Math.max(0, sinA),
          Math.max(0, sideWave - 0.5) * 1.5,
        );
        colTmp.lerp(colSpot, Math.min(0.92, spotStrength));
      }

      colors[vIdx * 3] = colTmp.r;
      colors[vIdx * 3 + 1] = colTmp.g;
      colors[vIdx * 3 + 2] = colTmp.b;

      skinIndices[vIdx * 4] = b0;
      skinIndices[vIdx * 4 + 1] = b1;
      skinWeights[vIdx * 4] = w0;
      skinWeights[vIdx * 4 + 1] = w1;
      vIdx++;
    }
  }

  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < radial; s++) {
      const a = r * (radial + 1) + s;
      const b = a + 1;
      const c = (r + 1) * (radial + 1) + s;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const bodyGeo = trackGeo(new THREE.BufferGeometry());
  bodyGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  bodyGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  bodyGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  bodyGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  bodyGeo.setIndex(indices);
  bodyGeo.computeVertexNormals();

  // Translate local vertices so body rests at Root.position.y in world space
  bodyGeo.translate(0, -1.42, 0);

  const skeleton = new THREE.Skeleton(boneList);
  const bodySkinned = new THREE.SkinnedMesh(bodyGeo, matBody);
  bodySkinned.name = 'Sucuri_Corpo';
  bodySkinned.castShadow = true;
  bodySkinned.receiveShadow = true;
  bodySkinned.frustumCulled = false;
  bodySkinned.bind(skeleton);
  root.add(bodySkinned);

  // Sculpted snake head mounted cleanly on Head bone
  const Head = bonesByName.get('Head')!;
  const headGeo = trackGeo(new THREE.SphereGeometry(0.175, 18, 14));
  headGeo.scale(0.95, 0.66, 1.58);
  const headMesh = new THREE.Mesh(headGeo, matHead);
  headMesh.position.set(0, 0.015, 0.22);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  Head.add(headMesh);

  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.032, 10, 8));
  const nostrilGeo = trackGeo(new THREE.SphereGeometry(0.014, 8, 6));
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, matEye);
    eye.position.set(side * 0.118, 0.072, 0.31);
    Head.add(eye);
    const nostril = new THREE.Mesh(nostrilGeo, matNostril);
    nostril.position.set(side * 0.055, 0.038, 0.45);
    Head.add(nostril);
  }

  return finalizeStats(root, boneList, geometries, materials);
}

/** Builds a streamlined Pirarucu or Boto-cor-de-rosa on the 9-bone aquatic rig */
export function createProceduralAquatic(
  animalId: 'pirarucu' | 'boto_rosa',
): ProceduralZooModelResult {
  const isBoto = animalId === 'boto_rosa';
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const matMain = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isBoto ? 0xeb9eb0 : 0x5c684b,
      roughness: isBoto ? 0.32 : 0.38,
      clearcoat: 0.65,
      clearcoatRoughness: 0.2,
    }),
  );
  const matAccent = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isBoto ? 0xf6ccd6 : 0xb8362a,
      roughness: 0.36,
      clearcoat: 0.5,
      side: THREE.DoubleSide,
    }),
  );
  const matEye = trackMat(
    new THREE.MeshPhysicalMaterial({ color: 0x0e0f12, roughness: 0.08, clearcoat: 1.0 }),
  );

  const root = new THREE.Group();
  root.name = isBoto ? 'Boto_Rosa_Modelo' : 'Pirarucu_Modelo';

  const Root = new THREE.Bone();
  Root.name = 'Root';
  Root.position.set(0, -0.1, 0);
  root.add(Root);

  const Spine = new THREE.Bone();
  Spine.name = 'Spine';
  Spine.position.set(0, 0, 0);
  Root.add(Spine);

  const Head = new THREE.Bone();
  Head.name = 'Head';
  Head.position.set(0, 0.02, 0.85);
  Spine.add(Head);

  const Tail1 = new THREE.Bone();
  Tail1.name = 'Tail1';
  Tail1.position.set(0, 0, -0.78);
  Spine.add(Tail1);

  const Tail2 = new THREE.Bone();
  Tail2.name = 'Tail2';
  Tail2.position.set(0, 0, -0.68);
  Tail1.add(Tail2);

  const TailFin = new THREE.Bone();
  TailFin.name = 'TailFin';
  TailFin.position.set(0, 0, -0.58);
  Tail2.add(TailFin);

  const FinL = new THREE.Bone();
  FinL.name = 'FinL';
  FinL.position.set(0.32, -0.14, 0.34);
  Spine.add(FinL);

  const FinR = new THREE.Bone();
  FinR.name = 'FinR';
  FinR.position.set(-0.32, -0.14, 0.34);
  Spine.add(FinR);

  const DorsalFin = new THREE.Bone();
  DorsalFin.name = 'DorsalFin';
  DorsalFin.position.set(0, 0.34, -0.2);
  Spine.add(DorsalFin);

  // --- BODY ---
  const bodyGeo = trackGeo(new THREE.SphereGeometry(0.46, 24, 18));
  bodyGeo.scale(isBoto ? 0.88 : 0.72, isBoto ? 0.9 : 0.96, 2.2);
  const body = new THREE.Mesh(bodyGeo, matMain);
  body.castShadow = true;
  body.receiveShadow = true;
  Spine.add(body);

  // --- HEAD ---
  const headGeo = trackGeo(new THREE.SphereGeometry(0.34, 18, 14));
  headGeo.scale(isBoto ? 0.92 : 0.74, isBoto ? 0.88 : 0.86, isBoto ? 1.18 : 1.35);
  const headMesh = new THREE.Mesh(headGeo, matMain);
  headMesh.position.set(0, 0, 0.14);
  headMesh.castShadow = true;
  Head.add(headMesh);

  if (isBoto) {
    // Signature long curved Boto rostrum
    const snoutGeo = trackGeo(new THREE.CapsuleGeometry(0.085, 0.56, 6, 10));
    snoutGeo.rotateX(Math.PI / 2);
    const snout = new THREE.Mesh(snoutGeo, matAccent);
    snout.position.set(0, -0.05, 0.62);
    snout.castShadow = true;
    Head.add(snout);
  }

  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.036, 10, 8));
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, matEye);
    eye.position.set(side * (isBoto ? 0.24 : 0.21), 0.08, 0.26);
    Head.add(eye);
  }

  // --- TAIL SEGMENTS ---
  const t1Geo = trackGeo(new THREE.CylinderGeometry(0.2, 0.34, 0.84, 16));
  t1Geo.rotateX(Math.PI / 2);
  const t1 = new THREE.Mesh(t1Geo, matMain);
  t1.position.set(0, 0, -0.32);
  t1.castShadow = true;
  Tail1.add(t1);

  const t2Geo = trackGeo(new THREE.CylinderGeometry(0.11, 0.22, 0.74, 14));
  t2Geo.rotateX(Math.PI / 2);
  const t2 = new THREE.Mesh(t2Geo, isBoto ? matMain : matAccent);
  t2.position.set(0, 0, -0.28);
  t2.castShadow = true;
  Tail2.add(t2);

  // Caudal fin: HORIZONTAL fluke for Boto-cor-de-rosa, VERTICAL fan for Pirarucu!
  const finGeo = trackGeo(new THREE.ConeGeometry(isBoto ? 0.58 : 0.52, 0.72, 4));
  if (isBoto) {
    finGeo.scale(1.18, 1.0, 0.14);
    finGeo.rotateX(Math.PI / 2);
  } else {
    finGeo.scale(0.16, 1.0, 1.15);
    finGeo.rotateX(Math.PI / 2);
  }
  const tailFinMesh = new THREE.Mesh(finGeo, matAccent);
  tailFinMesh.position.set(0, 0, -0.26);
  tailFinMesh.castShadow = true;
  TailFin.add(tailFinMesh);

  // Pectoral fins
  const pecGeo = trackGeo(new THREE.ConeGeometry(0.2, 0.62, 6));
  pecGeo.scale(0.22, 1.0, 0.92);
  for (const [bone, side] of [
    [FinL, 1],
    [FinR, -1],
  ] as const) {
    const fin = new THREE.Mesh(pecGeo, matAccent);
    fin.position.set(side * 0.22, -0.06, -0.14);
    fin.rotation.set(0.32, side * 0.4, -side * 1.12);
    fin.castShadow = true;
    bone.add(fin);
  }

  // Dorsal fin/ridge
  const dorGeo = trackGeo(
    new THREE.BoxGeometry(0.055, isBoto ? 0.16 : 0.26, isBoto ? 0.78 : 0.68),
  );
  const dor = new THREE.Mesh(dorGeo, matAccent);
  dor.position.set(0, isBoto ? 0.04 : 0.08, -0.12);
  dor.castShadow = true;
  DorsalFin.add(dor);

  const boneList = [Root, Spine, Head, Tail1, Tail2, TailFin, FinL, FinR, DorsalFin];
  return finalizeStats(root, boneList, geometries, materials);
}
