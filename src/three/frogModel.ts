import * as THREE from 'three';
import { RestTransformMap } from './animations';

export interface ProceduralFrogResult {
  group: THREE.Group;
  boneList: THREE.Bone[];
  restTransforms: RestTransformMap;
  stats: { meshes: number; vertices: number; triangles: number };
  dispose: () => void;
}

/** Builds a sculpted procedural Tree Frog (Perereca) on the 16-bone amphibian skeleton */
export function createProceduralFrog(): ProceduralFrogResult {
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

  // Moist vibrant tree-frog skin contrasted against matte pale belly & glossy golden eyes
  const matSkin = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x3b8c3e,
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 0.55,
      clearcoatRoughness: 0.25,
    }),
  );

  const matBelly = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9d3a3,
      roughness: 0.78,
      metalness: 0.0,
    }),
  );

  const matFeet = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd97a26,
      roughness: 0.42,
      metalness: 0.02,
    }),
  );

  const matIris = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe6a825,
      roughness: 0.16,
      metalness: 0.06,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    }),
  );

  const matPupil = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b0c10,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    }),
  );

  const root = new THREE.Group();
  root.name = 'Anfibio_Modelo';

  const Root = new THREE.Bone();
  Root.name = 'Root';
  Root.position.set(0, -0.56, 0);
  root.add(Root);

  const Spine = new THREE.Bone();
  Spine.name = 'Spine';
  Spine.position.set(0, 0, 0);
  Root.add(Spine);

  const Head = new THREE.Bone();
  Head.name = 'Head';
  Head.position.set(0, 0.12, 0.52);
  Spine.add(Head);

  const Tail = new THREE.Bone();
  Tail.name = 'Tail';
  Tail.position.set(0, -0.02, -0.58);
  Spine.add(Tail);

  // Front arms (L: +X, R: -X)
  const ArmL_Shoulder = new THREE.Bone();
  ArmL_Shoulder.name = 'ArmL_Shoulder';
  ArmL_Shoulder.position.set(0.36, -0.04, 0.34);
  Spine.add(ArmL_Shoulder);

  const ArmL_Elbow = new THREE.Bone();
  ArmL_Elbow.name = 'ArmL_Elbow';
  ArmL_Elbow.position.set(0.28, -0.14, 0.18);
  ArmL_Shoulder.add(ArmL_Elbow);

  const ArmL_Hand = new THREE.Bone();
  ArmL_Hand.name = 'ArmL_Hand';
  ArmL_Hand.position.set(0.12, -0.26, 0.16);
  ArmL_Elbow.add(ArmL_Hand);

  const ArmR_Shoulder = new THREE.Bone();
  ArmR_Shoulder.name = 'ArmR_Shoulder';
  ArmR_Shoulder.position.set(-0.36, -0.04, 0.34);
  Spine.add(ArmR_Shoulder);

  const ArmR_Elbow = new THREE.Bone();
  ArmR_Elbow.name = 'ArmR_Elbow';
  ArmR_Elbow.position.set(-0.28, -0.14, 0.18);
  ArmR_Shoulder.add(ArmR_Elbow);

  const ArmR_Hand = new THREE.Bone();
  ArmR_Hand.name = 'ArmR_Hand';
  ArmR_Hand.position.set(-0.12, -0.26, 0.16);
  ArmR_Elbow.add(ArmR_Hand);

  // Hind legs
  const LegL_Hip = new THREE.Bone();
  LegL_Hip.name = 'LegL_Hip';
  LegL_Hip.position.set(0.34, -0.06, -0.34);
  Spine.add(LegL_Hip);

  const LegL_Knee = new THREE.Bone();
  LegL_Knee.name = 'LegL_Knee';
  LegL_Knee.position.set(0.42, 0.12, 0.08);
  LegL_Hip.add(LegL_Knee);

  const LegL_Foot = new THREE.Bone();
  LegL_Foot.name = 'LegL_Foot';
  LegL_Foot.position.set(0.14, -0.44, -0.22);
  LegL_Knee.add(LegL_Foot);

  const LegR_Hip = new THREE.Bone();
  LegR_Hip.name = 'LegR_Hip';
  LegR_Hip.position.set(-0.34, -0.06, -0.34);
  Spine.add(LegR_Hip);

  const LegR_Knee = new THREE.Bone();
  LegR_Knee.name = 'LegR_Knee';
  LegR_Knee.position.set(-0.42, 0.12, 0.08);
  LegR_Hip.add(LegR_Knee);

  const LegR_Foot = new THREE.Bone();
  LegR_Foot.name = 'LegR_Foot';
  LegR_Foot.position.set(-0.14, -0.44, -0.22);
  LegR_Knee.add(LegR_Foot);

  // --- TORSO ---
  const bodyGeo = trackGeo(new THREE.SphereGeometry(0.56, 26, 20));
  bodyGeo.scale(0.86, 0.62, 1.15);
  const bodyMesh = new THREE.Mesh(bodyGeo, matSkin);
  bodyMesh.position.set(0, 0.02, -0.02);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  Spine.add(bodyMesh);

  const bellyGeo = trackGeo(new THREE.SphereGeometry(0.46, 20, 14));
  bellyGeo.scale(0.82, 0.45, 1.05);
  const bellyMesh = new THREE.Mesh(bellyGeo, matBelly);
  bellyMesh.position.set(0, -0.14, 0.05);
  Spine.add(bellyMesh);

  // --- HEAD ---
  const headGeo = trackGeo(new THREE.SphereGeometry(0.38, 22, 18));
  headGeo.scale(1.18, 0.66, 1.08);
  const headMesh = new THREE.Mesh(headGeo, matSkin);
  headMesh.position.set(0, 0.03, 0.22);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  Head.add(headMesh);

  // Throat sac
  const throatGeo = trackGeo(new THREE.SphereGeometry(0.24, 16, 12));
  throatGeo.scale(1.05, 0.68, 0.92);
  const throatMesh = new THREE.Mesh(throatGeo, matBelly);
  throatMesh.position.set(0, -0.12, 0.22);
  Head.add(throatMesh);

  // Raised golden eyes with horizontal pupils
  const eyeSocketGeo = trackGeo(new THREE.SphereGeometry(0.115, 14, 12));
  const irisGeo = trackGeo(new THREE.SphereGeometry(0.088, 12, 10));
  const pupilGeo = trackGeo(new THREE.SphereGeometry(0.048, 10, 8));
  pupilGeo.scale(0.45, 0.42, 1.18);

  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(eyeSocketGeo, matSkin);
    socket.position.set(side * 0.24, 0.2, 0.26);
    socket.castShadow = true;
    Head.add(socket);

    const iris = new THREE.Mesh(irisGeo, matIris);
    iris.position.set(side * 0.275, 0.215, 0.305);
    Head.add(iris);

    const pupil = new THREE.Mesh(pupilGeo, matPupil);
    pupil.position.set(side * 0.315, 0.215, 0.345);
    pupil.rotation.y = side * 0.45;
    Head.add(pupil);
  }

  // --- FRONT ARMS ---
  const upperArmGeo = trackGeo(new THREE.CapsuleGeometry(0.09, 0.24, 6, 10));
  const foreArmGeo = trackGeo(new THREE.CapsuleGeometry(0.075, 0.22, 6, 10));
  const palmGeo = trackGeo(new THREE.SphereGeometry(0.09, 12, 8));
  palmGeo.scale(1.2, 0.38, 1.35);
  const toePadGeo = trackGeo(new THREE.CapsuleGeometry(0.022, 0.08, 4, 6));
  toePadGeo.rotateX(Math.PI / 2);

  const buildArm = (side: 1 | -1, sBone: THREE.Bone, eBone: THREE.Bone, hBone: THREE.Bone) => {
    const upper = new THREE.Mesh(upperArmGeo, matSkin);
    upper.position.set(side * 0.14, -0.07, 0.09);
    upper.rotation.set(0.7, 0, side * 0.92);
    upper.castShadow = true;
    sBone.add(upper);

    const fore = new THREE.Mesh(foreArmGeo, matSkin);
    fore.position.set(side * 0.06, -0.13, 0.08);
    fore.rotation.set(0.45, 0, side * 0.38);
    fore.castShadow = true;
    eBone.add(fore);

    const palm = new THREE.Mesh(palmGeo, matFeet);
    palm.position.set(0, -0.02, 0.06);
    palm.castShadow = true;
    hBone.add(palm);

    for (let t = -1; t <= 1; t++) {
      const toe = new THREE.Mesh(toePadGeo, matFeet);
      toe.position.set(t * 0.045, -0.025, 0.13);
      toe.rotation.y = t * 0.32;
      hBone.add(toe);
    }
  };

  buildArm(1, ArmL_Shoulder, ArmL_Elbow, ArmL_Hand);
  buildArm(-1, ArmR_Shoulder, ArmR_Elbow, ArmR_Hand);

  // --- HIND LEGS ---
  const thighGeo = trackGeo(new THREE.CapsuleGeometry(0.14, 0.34, 8, 12));
  const calfGeo = trackGeo(new THREE.CapsuleGeometry(0.095, 0.38, 6, 10));
  const footGeo = trackGeo(new THREE.SphereGeometry(0.11, 12, 8));
  footGeo.scale(1.15, 0.35, 1.8);

  const buildLeg = (side: 1 | -1, hBone: THREE.Bone, kBone: THREE.Bone, fBone: THREE.Bone) => {
    const thigh = new THREE.Mesh(thighGeo, matSkin);
    thigh.position.set(side * 0.21, 0.06, 0.04);
    thigh.rotation.set(0.2, 0, -side * 1.15);
    thigh.castShadow = true;
    hBone.add(thigh);

    const calf = new THREE.Mesh(calfGeo, matSkin);
    calf.position.set(side * 0.07, -0.22, -0.11);
    calf.rotation.set(-0.46, 0, side * 0.28);
    calf.castShadow = true;
    kBone.add(calf);

    const foot = new THREE.Mesh(footGeo, matFeet);
    foot.position.set(side * 0.03, -0.01, 0.16);
    foot.rotation.y = side * 0.22;
    foot.castShadow = true;
    fBone.add(foot);
  };

  buildLeg(1, LegL_Hip, LegL_Knee, LegL_Foot);
  buildLeg(-1, LegR_Hip, LegR_Knee, LegR_Foot);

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

  root.scale.setScalar(1.55);

  return {
    group: root,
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
