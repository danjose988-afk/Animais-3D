import * as THREE from 'three';
import { MacawTextureSet } from './textures';

export interface MacawBoneMap {
  Root: THREE.Bone;
  Spine: THREE.Bone;
  Neck: THREE.Bone;
  Head: THREE.Bone;
  Tail: THREE.Bone;
  WingL_Shoulder: THREE.Bone;
  WingL_Elbow: THREE.Bone;
  WingL_Tip: THREE.Bone;
  WingR_Shoulder: THREE.Bone;
  WingR_Elbow: THREE.Bone;
  WingR_Tip: THREE.Bone;
}

export interface ProceduralMacawResult {
  group: THREE.Group;
  bones: MacawBoneMap;
  boneList: THREE.Bone[];
  restTransforms: Map<string, { position: THREE.Vector3; quaternion: THREE.Quaternion }>;
  stats: { meshes: number; vertices: number; triangles: number };
  dispose: () => void;
}

/** Creates a tapered sculpted feather blade pointing along -Z (or custom length/width) */
function createFeatherGeometry(length: number, width: number, curve = 0.03): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(width * 0.52, length * 0.16, width * 0.58, length * 0.62, 0, length);
  shape.bezierCurveTo(-width * 0.58, length * 0.62, -width * 0.52, length * 0.16, 0, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
    curveSegments: 8,
  });

  // Normalize UVs cleanly so feather texture spans root (0) to tip (1)
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uvs = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = Math.min(1, Math.max(0, y / length));
    const arch = Math.sin(t * Math.PI) * curve + t * t * curve * 0.35;
    pos.setZ(i, z - 0.006 - arch);
    uvs.setXY(i, x / width + 0.5, t);
  }
  pos.needsUpdate = true;
  uvs.needsUpdate = true;

  // Rotate so feather base sits at origin and blade extends toward -Z, flat in XZ
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a sculpted avian torso profile via LatheGeometry oriented along Z (+Z chest, -Z rump) */
function createTorsoGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -0.52),
    new THREE.Vector2(0.09, -0.44),
    new THREE.Vector2(0.16, -0.28),
    new THREE.Vector2(0.22, -0.06),
    new THREE.Vector2(0.24, 0.14),
    new THREE.Vector2(0.21, 0.30),
    new THREE.Vector2(0.15, 0.42),
    new THREE.Vector2(0.11, 0.48),
    new THREE.Vector2(0.001, 0.50),
  ];
  const geo = new THREE.LatheGeometry(pts, 22);
  geo.scale(0.92, 1.0, 0.86);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a hooked upper macaw beak via curved extrusion */
function createUpperBeakGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.08);
  shape.quadraticCurveTo(0.18, 0.11, 0.27, -0.03);
  shape.quadraticCurveTo(0.30, -0.14, 0.22, -0.21);
  shape.quadraticCurveTo(0.20, -0.10, 0.11, -0.06);
  shape.quadraticCurveTo(0.04, -0.04, 0, -0.04);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.10,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.022,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.translate(0, 0, -0.05);
  // Rotate so beak faces +Z
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a chunky black lower macaw mandible */
function createLowerBeakGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.01);
  shape.quadraticCurveTo(0.12, -0.01, 0.16, -0.06);
  shape.quadraticCurveTo(0.13, -0.13, 0.04, -0.12);
  shape.quadraticCurveTo(0.0, -0.08, 0, -0.01);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.016,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -0.04);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function createProceduralMacaw(
  textures: MacawTextureSet,
  variant: 'azul' | 'vermelha' = 'azul',
): ProceduralMacawResult {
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

  const isBlue = variant === 'azul';

  // Distinct PBR materials across silhouette parts (varied roughness for tactile realism)
  const matBody = trackMat(
    new THREE.MeshStandardMaterial({
      ...(isBlue
        ? { color: 0xf4c425 }
        : { map: textures.bodyPlumageMap }),
      bumpMap: textures.featherBumpMap,
      bumpScale: 0.018,
      roughness: 0.82,
      metalness: 0.02,
    }),
  );

  const matRedFeather = trackMat(
    new THREE.MeshStandardMaterial({
      ...(isBlue
        ? { color: 0x0f62b5 }
        : { map: textures.featherRedMap }),
      bumpMap: textures.featherBumpMap,
      bumpScale: 0.022,
      roughness: 0.62,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
  );

  const matGoldFeather = trackMat(
    new THREE.MeshStandardMaterial({
      ...(isBlue
        ? { color: 0x1b7fd4 }
        : { map: textures.featherGoldMap }),
      bumpMap: textures.featherBumpMap,
      bumpScale: 0.022,
      roughness: 0.56,
      metalness: 0.06,
      side: THREE.DoubleSide,
    }),
  );

  const matBlueFeather = trackMat(
    new THREE.MeshStandardMaterial({
      ...(isBlue
        ? { color: 0x0b3f8c }
        : { map: textures.featherBlueMap }),
      bumpMap: textures.featherBumpMap,
      bumpScale: 0.024,
      roughness: 0.5,
      metalness: 0.1,
      side: THREE.DoubleSide,
    }),
  );

  const matTailFeather = trackMat(
    new THREE.MeshStandardMaterial({
      ...(isBlue
        ? { color: 0x1366ba }
        : { map: textures.featherTailMap }),
      bumpMap: textures.featherBumpMap,
      bumpScale: 0.022,
      roughness: 0.56,
      metalness: 0.06,
      side: THREE.DoubleSide,
    }),
  );

  const matFace = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.faceMap,
      roughness: 0.78,
      metalness: 0.0,
    }),
  );

  const matBeakUpper = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf1ece1,
      roughness: 0.28,
      metalness: 0.04,
      clearcoat: 0.35,
      clearcoatRoughness: 0.32,
    }),
  );

  const matBeakLower = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x1b1d22,
      roughness: 0.3,
      metalness: 0.08,
      clearcoat: 0.4,
      clearcoatRoughness: 0.28,
    }),
  );

  const matIris = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6d99a,
      roughness: 0.22,
      metalness: 0.0,
    }),
  );

  const matPupil = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b0c10,
      roughness: 0.06,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    }),
  );

  const matFeet = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6f7378,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );

  const matClaw = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1f2024,
      roughness: 0.42,
      metalness: 0.08,
    }),
  );

  // Build real anatomical bone hierarchy matching the auto-rigger schema
  const root = new THREE.Group();
  root.name = 'Arara_Modelo';

  const Root = new THREE.Bone();
  Root.name = 'Root';
  Root.position.set(0, 0, 0);
  root.add(Root);

  const Spine = new THREE.Bone();
  Spine.name = 'Spine';
  Spine.position.set(0, 0, 0);
  Root.add(Spine);

  const Neck = new THREE.Bone();
  Neck.name = 'Neck';
  Neck.position.set(0, 0.06, 0.36);
  Spine.add(Neck);

  const Head = new THREE.Bone();
  Head.name = 'Head';
  Head.position.set(0, 0.07, 0.18);
  Neck.add(Head);

  const Tail = new THREE.Bone();
  Tail.name = 'Tail';
  Tail.position.set(0, -0.02, -0.44);
  Spine.add(Tail);

  const WingL_Shoulder = new THREE.Bone();
  WingL_Shoulder.name = 'WingL_Shoulder';
  WingL_Shoulder.position.set(0.16, 0.08, 0.12);
  Spine.add(WingL_Shoulder);

  const WingL_Elbow = new THREE.Bone();
  WingL_Elbow.name = 'WingL_Elbow';
  WingL_Elbow.position.set(0.62, 0.02, -0.06);
  WingL_Shoulder.add(WingL_Elbow);

  const WingL_Tip = new THREE.Bone();
  WingL_Tip.name = 'WingL_Tip';
  WingL_Tip.position.set(0.58, 0.0, -0.04);
  WingL_Elbow.add(WingL_Tip);

  const WingR_Shoulder = new THREE.Bone();
  WingR_Shoulder.name = 'WingR_Shoulder';
  WingR_Shoulder.position.set(-0.16, 0.08, 0.12);
  Spine.add(WingR_Shoulder);

  const WingR_Elbow = new THREE.Bone();
  WingR_Elbow.name = 'WingR_Elbow';
  WingR_Elbow.position.set(-0.62, 0.02, -0.06);
  WingR_Shoulder.add(WingR_Elbow);

  const WingR_Tip = new THREE.Bone();
  WingR_Tip.name = 'WingR_Tip';
  WingR_Tip.position.set(-0.58, 0.0, -0.04);
  WingR_Elbow.add(WingR_Tip);

  // --- TORSO ---
  const torsoMesh = new THREE.Mesh(trackGeo(createTorsoGeometry()), matBody);
  torsoMesh.name = 'Corpo';
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  Spine.add(torsoMesh);

  // Soft chest keel contour
  const chestGeo = trackGeo(new THREE.SphereGeometry(0.19, 18, 14));
  chestGeo.scale(0.95, 0.85, 1.15);
  const chestMesh = new THREE.Mesh(chestGeo, matBody);
  chestMesh.position.set(0, -0.04, 0.18);
  chestMesh.castShadow = true;
  chestMesh.receiveShadow = true;
  Spine.add(chestMesh);

  // --- TUCKED FEET (Zygodactyl claws) ---
  const footLegGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.02, 0.15, 8));
  const toeGeo = trackGeo(new THREE.CapsuleGeometry(0.014, 0.055, 4, 6));
  const clawGeo = trackGeo(new THREE.ConeGeometry(0.011, 0.042, 6));
  clawGeo.rotateX(Math.PI * 0.65);

  for (const side of [-1, 1]) {
    const footGroup = new THREE.Group();
    footGroup.position.set(side * 0.09, -0.17, -0.24);
    footGroup.rotation.x = 1.05;

    const leg = new THREE.Mesh(footLegGeo, matFeet);
    leg.castShadow = true;
    footGroup.add(leg);

    for (let t = -1; t <= 1; t++) {
      const toe = new THREE.Mesh(toeGeo, matFeet);
      toe.position.set(t * 0.022, -0.08, 0.028);
      toe.rotation.x = 0.72;
      toe.rotation.z = -t * 0.25;
      footGroup.add(toe);

      const claw = new THREE.Mesh(clawGeo, matClaw);
      claw.position.set(t * 0.028, -0.11, 0.068);
      footGroup.add(claw);
    }
    Spine.add(footGroup);
  }

  // --- NECK & HEAD ---
  const neckGeo = trackGeo(new THREE.SphereGeometry(0.155, 16, 14));
  neckGeo.scale(0.95, 0.92, 1.25);
  const neckMesh = new THREE.Mesh(neckGeo, matBody);
  neckMesh.position.set(0, 0.02, 0.05);
  neckMesh.castShadow = true;
  Neck.add(neckMesh);

  // Red crown & nape
  const skullGeo = trackGeo(new THREE.SphereGeometry(0.165, 22, 18));
  skullGeo.scale(0.94, 0.94, 1.12);
  const skullMesh = new THREE.Mesh(skullGeo, matBody);
  skullMesh.position.set(0, 0.04, 0.08);
  skullMesh.castShadow = true;
  skullMesh.receiveShadow = true;
  Head.add(skullMesh);

  // Iconic bare white cheek patches with red bristle stripes
  const patchGeo = trackGeo(new THREE.SphereGeometry(0.095, 16, 12));
  patchGeo.scale(0.55, 0.72, 1.18);
  for (const side of [-1, 1]) {
    const patch = new THREE.Mesh(patchGeo, matFace);
    patch.position.set(side * 0.11, 0.015, 0.11);
    patch.rotation.y = side * 0.35;
    Head.add(patch);

    const iris = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.027, 12, 10)), matIris);
    iris.position.set(side * 0.132, 0.042, 0.145);
    Head.add(iris);

    const pupil = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.018, 10, 8)), matPupil);
    pupil.position.set(side * 0.148, 0.042, 0.156);
    Head.add(pupil);
  }

  // Sculpted ivory hooked upper beak & black lower mandible
  const upperBeak = new THREE.Mesh(trackGeo(createUpperBeakGeometry()), matBeakUpper);
  upperBeak.name = 'Bico_Superior';
  upperBeak.position.set(0, 0.02, 0.21);
  upperBeak.castShadow = true;
  Head.add(upperBeak);

  const lowerBeak = new THREE.Mesh(trackGeo(createLowerBeakGeometry()), matBeakLower);
  lowerBeak.name = 'Bico_Inferior';
  lowerBeak.position.set(0, -0.025, 0.185);
  lowerBeak.castShadow = true;
  Head.add(lowerBeak);

  // --- TAIL (Multi-layered red/gold/blue tail fan) ---
  const tailCenterGeo = trackGeo(createFeatherGeometry(1.18, 0.16, 0.04));
  const tailMidGeo = trackGeo(createFeatherGeometry(0.96, 0.15, 0.035));
  const tailOuterGeo = trackGeo(createFeatherGeometry(0.72, 0.14, 0.03));
  const tailBlueGeo = trackGeo(createFeatherGeometry(0.56, 0.13, 0.02));

  const tailCenter = new THREE.Mesh(tailCenterGeo, matTailFeather);
  tailCenter.position.set(0, 0.01, 0);
  tailCenter.castShadow = true;
  Tail.add(tailCenter);

  for (const side of [-1, 1]) {
    const t1 = new THREE.Mesh(tailMidGeo, matTailFeather);
    t1.position.set(side * 0.055, 0.0, 0.01);
    t1.rotation.y = side * -0.14;
    t1.castShadow = true;
    Tail.add(t1);

    const t2 = new THREE.Mesh(tailOuterGeo, matGoldFeather);
    t2.position.set(side * 0.11, -0.015, 0.02);
    t2.rotation.y = side * -0.29;
    t2.castShadow = true;
    Tail.add(t2);

    const tBlue = new THREE.Mesh(tailBlueGeo, matBlueFeather);
    tBlue.position.set(side * 0.038, 0.038, 0.03);
    tBlue.rotation.y = side * -0.09;
    tBlue.castShadow = true;
    Tail.add(tBlue);
  }

  // --- WINGS (Shared sculpted feather geometries, layered across Shoulder -> Elbow -> Tip) ---
  const shoulderMuscleGeo = trackGeo(new THREE.CapsuleGeometry(0.088, 0.56, 6, 12));
  shoulderMuscleGeo.rotateZ(Math.PI / 2);

  const forearmMuscleGeo = trackGeo(new THREE.CapsuleGeometry(0.068, 0.54, 6, 12));
  forearmMuscleGeo.rotateZ(Math.PI / 2);

  const covertRedGeo = trackGeo(createFeatherGeometry(0.38, 0.15, 0.03));
  const covertGoldGeo = trackGeo(createFeatherGeometry(0.46, 0.15, 0.03));
  const secondaryBlueGeo = trackGeo(createFeatherGeometry(0.68, 0.16, 0.035));
  const primaryBlueGeo = trackGeo(createFeatherGeometry(0.92, 0.16, 0.045));
  const outerPrimaryGeo = trackGeo(createFeatherGeometry(1.14, 0.15, 0.055));

  const buildWingSide = (
    side: 1 | -1,
    shoulderBone: THREE.Bone,
    elbowBone: THREE.Bone,
    tipBone: THREE.Bone,
  ) => {
    // 1. Shoulder / Inner wing arm (red leading edge + red/yellow/blue inner feathers)
    const armMesh = new THREE.Mesh(shoulderMuscleGeo, matBody);
    armMesh.position.set(side * 0.30, 0.01, -0.02);
    armMesh.rotation.y = side * 0.11;
    armMesh.scale.set(1.0, 0.65, 1.35);
    armMesh.castShadow = true;
    armMesh.receiveShadow = true;
    shoulderBone.add(armMesh);

    // Inner red coverts (upper & lower rows)
    for (let i = 0; i < 6; i++) {
      const f = i / 5;
      const x = side * (0.08 + f * 0.52);
      const z = 0.06 - f * 0.07;

      const redUpper = new THREE.Mesh(covertRedGeo, matRedFeather);
      redUpper.position.set(x, 0.035, z);
      redUpper.rotation.y = side * (-0.06 - f * 0.08);
      redUpper.rotation.x = 0.04;
      redUpper.scale.setScalar(0.95 + f * 0.14);
      redUpper.castShadow = true;
      shoulderBone.add(redUpper);

      const goldMid = new THREE.Mesh(covertGoldGeo, matGoldFeather);
      goldMid.position.set(x + side * 0.02, 0.01, z - 0.12);
      goldMid.rotation.y = side * (-0.08 - f * 0.12);
      goldMid.scale.setScalar(0.88 + f * 0.18);
      goldMid.castShadow = true;
      shoulderBone.add(goldMid);

      const secBlue = new THREE.Mesh(secondaryBlueGeo, matBlueFeather);
      secBlue.position.set(x + side * 0.03, -0.012, z - 0.22);
      secBlue.rotation.y = side * (-0.06 - f * 0.12);
      secBlue.scale.setScalar(0.85 + f * 0.18);
      secBlue.castShadow = true;
      shoulderBone.add(secBlue);
    }

    // 2. Elbow / Forearm wing segment
    const foreMesh = new THREE.Mesh(forearmMuscleGeo, matRedFeather);
    foreMesh.position.set(side * 0.28, 0.0, 0.0);
    foreMesh.rotation.y = side * 0.06;
    foreMesh.scale.set(1.0, 0.55, 1.15);
    foreMesh.castShadow = true;
    elbowBone.add(foreMesh);

    for (let i = 0; i < 6; i++) {
      const f = i / 5;
      const x = side * (0.04 + f * 0.50);
      const z = 0.03 - f * 0.04;

      const redTop = new THREE.Mesh(covertRedGeo, matRedFeather);
      redTop.position.set(x, 0.026, z);
      redTop.rotation.y = side * (-0.16 - f * 0.18);
      redTop.scale.setScalar(0.85 - f * 0.12);
      redTop.castShadow = true;
      elbowBone.add(redTop);

      const goldBand = new THREE.Mesh(covertGoldGeo, matGoldFeather);
      goldBand.position.set(x + side * 0.02, 0.005, z - 0.09);
      goldBand.rotation.y = side * (-0.2 - f * 0.22);
      goldBand.scale.setScalar(0.9 - f * 0.1);
      goldBand.castShadow = true;
      elbowBone.add(goldBand);

      const prim = new THREE.Mesh(primaryBlueGeo, matBlueFeather);
      prim.position.set(x + side * 0.03, -0.014, z - 0.18);
      prim.rotation.y = side * (-0.22 - f * 0.3);
      prim.scale.setScalar(0.86 + f * 0.18);
      prim.castShadow = true;
      elbowBone.add(prim);
    }

    // 3. Wrist / Primary splayed finger feathers (characteristic scarlet macaw silhouette!)
    const splayAngles = [-0.66, -0.82, -0.98, -1.14, -1.29, -1.44, -1.58];
    const splayLengths = [0.76, 0.88, 0.98, 1.06, 1.04, 0.94, 0.78];
    const splayYOffsets = [-0.01, 0.0, 0.01, 0.02, 0.03, 0.045, 0.06];

    for (let i = 0; i < splayAngles.length; i++) {
      const feather = new THREE.Mesh(outerPrimaryGeo, matBlueFeather);
      feather.position.set(side * (0.04 + i * 0.018), splayYOffsets[i], 0.01 - i * 0.012);
      feather.rotation.y = side * splayAngles[i];
      feather.rotation.z = side * (0.03 + i * 0.025);
      feather.scale.set(0.95 - i * 0.04, 1.0, splayLengths[i]);
      feather.castShadow = true;
      tipBone.add(feather);
    }

    // Accent turquoise-blue small leading coverts on wrist
    for (let i = 0; i < 3; i++) {
      const tipCovert = new THREE.Mesh(covertGoldGeo, i === 0 ? matRedFeather : matBlueFeather);
      tipCovert.position.set(side * (0.02 + i * 0.05), 0.022, 0.03 - i * 0.02);
      tipCovert.rotation.y = side * (-0.75 - i * 0.25);
      tipCovert.scale.set(0.68, 0.9, 0.56 - i * 0.08);
      tipBone.add(tipCovert);
    }
  };

  buildWingSide(1, WingL_Shoulder, WingL_Elbow, WingL_Tip);
  buildWingSide(-1, WingR_Shoulder, WingR_Elbow, WingR_Tip);

  // Subtle initial hero wing dihedral so the rest pose resembles the soaring print
  WingL_Shoulder.rotation.set(0.08, -0.06, 0.14);
  WingR_Shoulder.rotation.set(0.08, 0.06, -0.14);
  WingL_Elbow.rotation.set(0.0, 0.0, -0.04);
  WingR_Elbow.rotation.set(0.0, 0.0, 0.04);
  Head.rotation.set(0.04, -0.12, 0.02);

  const bones: MacawBoneMap = {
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
  };

  const boneList = Object.values(bones);

  // Capture exact rest transforms so animation clips compose cleanly relative to rest
  const restTransforms = new Map<string, { position: THREE.Vector3; quaternion: THREE.Quaternion }>();
  for (const b of boneList) {
    restTransforms.set(b.name, {
      position: b.position.clone(),
      quaternion: b.quaternion.clone(),
    });
  }

  // Count mesh stats
  let meshes = 0;
  let vertices = 0;
  let triangles = 0;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      meshes++;
      const pos = mesh.geometry.attributes.position;
      if (pos) vertices += pos.count;
      if (mesh.geometry.index) triangles += mesh.geometry.index.count / 3;
      else if (pos) triangles += pos.count / 3;
    }
  });

  // Slightly normalize total scale so wingspan is ~4.2 units (ideal for camera framing)
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const wingspan = Math.max(size.x, 0.001);
  root.scale.setScalar(4.2 / wingspan);

  return {
    group: root,
    bones,
    boneList,
    restTransforms,
    stats: {
      meshes,
      vertices,
      triangles: Math.round(triangles),
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
