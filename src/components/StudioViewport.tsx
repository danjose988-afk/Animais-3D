import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AiDetectionResult,
  ANIMATION_PRESETS,
  AnimationParams,
  AnimationPresetId,
  CameraPresetId,
  clampSerpentSegments,
  CustomJointPositions,
  DEFAULT_RIG_CONFIG,
  getDefaultAnimalForSpecies,
  getDefaultPresetForSpecies,
  getSerpentJointOrder,
  getZooAnimal,
  ImportedClipSummary,
  JointName,
  MIRROR_JOINT_MAP,
  ModelStats,
  NormalizedPoint2D,
  PlaybackState,
  RigArchetype,
  RigConfig,
  SavedRigProject,
  SpeciesId,
  StudioThemeId,
  ZooAnimalId,
} from '../types';
import { buildAllAnimationClips, buildAnimationClip, RestTransformMap } from '../three/animations';
import { exportModelToGlb, ExportGlbResult } from '../three/exportGlb';
import { createProceduralFrog } from '../three/frogModel';
import { createProceduralMacaw } from '../three/macawModel';
import { retargetReferenceGlbClips, RetargetedClipItem } from '../three/retarget';
import {
  buildAutoRiggedModel,
  createJointMarkers,
  JointMarkersController,
  ParsedUploadedGlb,
  parseGlbFile,
  resamplePolyline3D,
  resampleSerpentCustomJoints,
} from '../three/rigEngine';
import { createMacawTextures } from '../three/textures';
import {
  createProceduralAquatic,
  createProceduralQuadruped,
  createProceduralSerpent,
} from '../three/zooModels';

export interface StudioController {
  loadGlbFile: (file: File) => Promise<void>;
  restoreDemo: () => void;
  setSpecies: (species: SpeciesId) => void;
  setAnimal: (animalId: ZooAnimalId) => void;
  setPreset: (preset: AnimationPresetId) => void;
  setParams: (params: AnimationParams) => void;
  setPlaying: (playing: boolean) => void;
  scrubTo: (time: number) => void;
  setCameraPreset: (cam: CameraPresetId) => void;
  setShowSkeleton: (show: boolean) => void;
  setRestPoseMode: (enabled: boolean) => void;
  setEditJointsMode: (enabled: boolean) => void;
  setSelectedJoint: (joint: JointName | null) => void;
  setSymmetry: (enabled: boolean) => void;
  centerMidlineJoints: () => void;
  resetCustomJoints: () => void;
  setTheme: (theme: StudioThemeId) => void;
  applyRigConfig: (config: RigConfig) => void;
  setSerpentSegments: (count: number) => void;
  detectWithAi: () => Promise<AiDetectionResult>;
  importReferenceGlb: (file: File) => Promise<ImportedClipSummary[]>;
  selectImportedClip: (id: string | null) => void;
  clearImportedClips: () => void;
  getProjectData: () => SavedRigProject;
  applyProjectData: (project: SavedRigProject) => void;
  exportGlb: (exportAllClips: boolean) => Promise<ExportGlbResult>;
  resetView: () => void;
}

interface StudioViewportProps {
  onStatsChange: (stats: ModelStats) => void;
  onPlaybackChange: (state: PlaybackState) => void;
  onSelectedJointChange: (joint: JointName | null) => void;
  onCustomJointsStateChange: (hasCustom: boolean) => void;
  onError: (message: string | null) => void;
}

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  tres_quartos: { pos: [3.2, 1.35, 4.4], target: [0, 0.05, 0] },
  frente: { pos: [0, 0.35, 5.2], target: [0, 0.05, 0] },
  topo: { pos: [0.01, 5.8, 1.0], target: [0, 0, -0.05] },
  lateral: { pos: [5.4, 0.45, 0.15], target: [0, 0.05, 0] },
};

const THEME_CONFIG: Record<
  StudioThemeId,
  {
    bg: number;
    fog: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    keyColor: number;
    keyIntensity: number;
    rimColor: number;
    rimIntensity: number;
    floorRingOpacity: number;
    shadowOpacity: number;
    floorTint: number;
  }
> = {
  claro: {
    bg: 0xe7e9ee,
    fog: 0xe7e9ee,
    hemiSky: 0xdce6f5,
    hemiGround: 0xc2b9b0,
    hemiIntensity: 1.05,
    keyColor: 0xfff5e6,
    keyIntensity: 2.35,
    rimColor: 0xc7dcf7,
    rimIntensity: 0.95,
    floorRingOpacity: 0.52,
    shadowOpacity: 0.42,
    floorTint: 0x1e293b,
  },
  escuro: {
    bg: 0x14171d,
    fog: 0x14171d,
    hemiSky: 0x6f89b8,
    hemiGround: 0x26211c,
    hemiIntensity: 0.9,
    keyColor: 0xffeeda,
    keyIntensity: 2.65,
    rimColor: 0x8fb8ff,
    rimIntensity: 1.45,
    floorRingOpacity: 0.24,
    shadowOpacity: 0.6,
    floorTint: 0xe2e8f0,
  },
  ceu: {
    bg: 0xc9e1f2,
    fog: 0xc9e1f2,
    hemiSky: 0xbde0ff,
    hemiGround: 0x9fa37d,
    hemiIntensity: 1.15,
    keyColor: 0xfff2d6,
    keyIntensity: 2.6,
    rimColor: 0xfff8eb,
    rimIntensity: 0.85,
    floorRingOpacity: 0.22,
    shadowOpacity: 0.28,
    floorTint: 0x1e3a5f,
  },
};

const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _pointer = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export const StudioViewport = forwardRef<StudioController, StudioViewportProps>(
  function StudioViewport(
    {
      onStatsChange,
      onPlaybackChange,
      onSelectedJointChange,
      onCustomJointsStateChange,
      onError,
    },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [contextLost, setContextLost] = useState(false);

    const callbacksRef = useRef({
      onStatsChange,
      onPlaybackChange,
      onSelectedJointChange,
      onCustomJointsStateChange,
      onError,
    });
    callbacksRef.current = {
      onStatsChange,
      onPlaybackChange,
      onSelectedJointChange,
      onCustomJointsStateChange,
      onError,
    };

    const controllerRef = useRef<StudioController | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        loadGlbFile: async (file) => controllerRef.current?.loadGlbFile(file),
        restoreDemo: () => controllerRef.current?.restoreDemo(),
        setSpecies: (sp) => controllerRef.current?.setSpecies(sp),
        setAnimal: (id) => controllerRef.current?.setAnimal(id),
        setPreset: (p) => controllerRef.current?.setPreset(p),
        setParams: (p) => controllerRef.current?.setParams(p),
        setPlaying: (v) => controllerRef.current?.setPlaying(v),
        scrubTo: (t) => controllerRef.current?.scrubTo(t),
        setCameraPreset: (c) => controllerRef.current?.setCameraPreset(c),
        setShowSkeleton: (s) => controllerRef.current?.setShowSkeleton(s),
        setRestPoseMode: (r) => controllerRef.current?.setRestPoseMode(r),
        setEditJointsMode: (e) => controllerRef.current?.setEditJointsMode(e),
        setSelectedJoint: (j) => controllerRef.current?.setSelectedJoint(j),
        setSymmetry: (s) => controllerRef.current?.setSymmetry(s),
        centerMidlineJoints: () => controllerRef.current?.centerMidlineJoints(),
        resetCustomJoints: () => controllerRef.current?.resetCustomJoints(),
        setTheme: (t) => controllerRef.current?.setTheme(t),
        applyRigConfig: (cfg) => controllerRef.current?.applyRigConfig(cfg),
        setSerpentSegments: (count) => controllerRef.current?.setSerpentSegments(count),
        detectWithAi: async () => {
          if (!controllerRef.current) throw new Error('Cena 3D ainda não inicializada.');
          return controllerRef.current.detectWithAi();
        },
        importReferenceGlb: async (file) => {
          if (!controllerRef.current) throw new Error('Cena 3D ainda não inicializada.');
          return controllerRef.current.importReferenceGlb(file);
        },
        selectImportedClip: (id) => controllerRef.current?.selectImportedClip(id),
        clearImportedClips: () => controllerRef.current?.clearImportedClips(),
        getProjectData: () => {
          if (!controllerRef.current) {
            return {
              version: 1,
              species: 'ave',
              animalId: 'arara_azul',
              modelName: 'Arara_Azul',
              rigConfig: { ...DEFAULT_RIG_CONFIG },
              customJoints: null,
              params: { speed: 1, amplitude: 1, spread: 0 },
            };
          }
          return controllerRef.current.getProjectData();
        },
        applyProjectData: (proj) => controllerRef.current?.applyProjectData(proj),
        exportGlb: async (all) => {
          if (!controllerRef.current) throw new Error('Cena 3D ainda não inicializada.');
          return controllerRef.current.exportGlb(all);
        },
        resetView: () => controllerRef.current?.resetView(),
      }),
      [],
    );

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareGl();

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.appendChild(renderer.domElement);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const handleContextRestored = () => {
        setContextLost(false);
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(THEME_CONFIG.claro.bg);
      scene.fog = new THREE.Fog(THEME_CONFIG.claro.fog, 14, 34);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(
        38,
        Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
        0.1,
        100,
      );
      camera.position.set(...CAMERA_PRESETS.tres_quartos.pos);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.065;
      controls.minDistance = 1.6;
      controls.maxDistance = 12.0;
      controls.maxPolarAngle = Math.PI * 0.65;
      controls.target.set(...CAMERA_PRESETS.tres_quartos.target);
      controls.update();

      // 3D Joint Dragging Gizmo (TransformControls r167+ uses getHelper())
      const transformControls = new TransformControls(camera, renderer.domElement);
      transformControls.setMode('translate');
      transformControls.setSpace('world');
      transformControls.setSize(0.72);
      const transformHelper = transformControls.getHelper();
      transformHelper.renderOrder = 1005;
      transformHelper.visible = false;
      scene.add(transformHelper);

      let camTransitionActive = false;
      _targetCamPos.set(...CAMERA_PRESETS.tres_quartos.pos);
      _targetLookAt.set(...CAMERA_PRESETS.tres_quartos.target);

      controls.addEventListener('start', () => {
        camTransitionActive = false;
      });

      const hemiLight = new THREE.HemisphereLight(
        THEME_CONFIG.claro.hemiSky,
        THEME_CONFIG.claro.hemiGround,
        THEME_CONFIG.claro.hemiIntensity,
      );
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(
        THEME_CONFIG.claro.keyColor,
        THEME_CONFIG.claro.keyIntensity,
      );
      keyLight.position.set(4.5, 6.8, 5.2);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.width = 2048;
      keyLight.shadow.mapSize.height = 2048;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 20;
      const d = 4.2;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.025;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(
        THEME_CONFIG.claro.rimColor,
        THEME_CONFIG.claro.rimIntensity,
      );
      rimLight.position.set(-4.2, 3.0, -5.5);
      scene.add(rimLight);

      const textures = createMacawTextures(renderer);

      const floorGeo = new THREE.PlaneGeometry(5.8, 5.8);
      floorGeo.rotateX(-Math.PI / 2);
      const floorRingMat = new THREE.MeshBasicMaterial({
        map: textures.floorRingMap,
        color: THEME_CONFIG.claro.floorTint,
        transparent: true,
        opacity: THEME_CONFIG.claro.floorRingOpacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const floorRing = new THREE.Mesh(floorGeo, floorRingMat);
      floorRing.position.y = -1.62;
      scene.add(floorRing);

      const shadowGeo = new THREE.PlaneGeometry(4.6, 3.4);
      shadowGeo.rotateX(-Math.PI / 2);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: textures.contactShadowMap,
        transparent: true,
        opacity: THEME_CONFIG.claro.shadowOpacity,
        depthWrite: false,
      });
      const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
      contactShadow.position.y = -1.6;
      scene.add(contactShadow);

      // Mutable studio state
      let activeGroup: THREE.Object3D | null = null;
      let activeMixer: THREE.AnimationMixer | null = null;
      let activeAction: THREE.AnimationAction | null = null;
      let activeDispose: (() => void) | null = null;
      let activeRestTransforms: RestTransformMap = new Map();
      let jointMarkers: JointMarkersController | null = null;
      let parsedUpload: ParsedUploadedGlb | null = null;
      let activeFileName = 'Arara_Azul';
      let currentSpecies: SpeciesId = 'ave';
      let currentAnimalId: ZooAnimalId = 'arara_azul';
      let currentRigType: RigArchetype = 'ave';
      let currentPreset: AnimationPresetId = 'voo';
      let lastMeshStats = { meshes: 0, vertices: 0, triangles: 0, bonesCount: 0 };
      let currentParams: AnimationParams = { speed: 1.0, amplitude: 1.0, spread: 0.0 };
      let currentRigConfig: RigConfig = { ...DEFAULT_RIG_CONFIG };
      let customJoints: CustomJointPositions | null = null;
      let currentTheme: StudioThemeId = 'claro';
      let showSkeleton = false;
      let restPoseMode = false;
      let editJointsMode = false;
      let selectedJoint: JointName | null = null;
      // Independent per-joint dragging by default so asymmetric poses align cleanly
      let symmetryEnabled = false;
      let isDraggingGizmo = false;
      let isPlaying = true;
      let currentClipDuration = 1.05;
      let currentStatsSource: 'demo' | 'upload' = 'demo';
      let importedClips: RetargetedClipItem[] = [];
      let activeImportedClipId: string | null = null;

      const emitPlayback = (time?: number) => {
        const t = time ?? (activeAction ? activeAction.time : 0);
        callbacksRef.current.onPlaybackChange({
          playing: isPlaying,
          currentTime: t,
          duration: currentClipDuration,
        });
      };

      const attachGizmoToJoint = (name: JointName | null) => {
        selectedJoint = name;
        callbacksRef.current.onSelectedJointChange(name);
        if (jointMarkers) {
          jointMarkers.setSelected(editJointsMode ? name : null);
        }
        if (
          editJointsMode &&
          currentStatsSource === 'upload' &&
          name &&
          jointMarkers &&
          jointMarkers.markerByName.has(name)
        ) {
          const marker = jointMarkers.markerByName.get(name)!;
          transformControls.attach(marker);
          transformHelper.visible = true;
        } else {
          transformControls.detach();
          transformHelper.visible = false;
        }
      };

      const applyNeutralRestPose = () => {
        if (!activeGroup) return;
        activeRestTransforms.forEach((rest, name) => {
          const bone = activeGroup?.getObjectByName(name);
          if (bone) {
            bone.position.copy(rest.position);
            bone.quaternion.copy(rest.quaternion);
          }
        });
        activeGroup.updateMatrixWorld(true);
        if (jointMarkers && (showSkeleton || editJointsMode) && !isDraggingGizmo) {
          jointMarkers.syncFromBones();
        }
      };

      const clearActiveModel = () => {
        transformControls.detach();
        transformHelper.visible = false;
        if (jointMarkers) {
          scene.remove(jointMarkers.group);
          jointMarkers.dispose();
          jointMarkers = null;
        }
        if (activeMixer) {
          activeMixer.stopAllAction();
          if (activeGroup) activeMixer.uncacheRoot(activeGroup);
          activeMixer = null;
          activeAction = null;
        }
        if (activeGroup) {
          scene.remove(activeGroup);
          activeGroup = null;
        }
        if (activeDispose) {
          activeDispose();
          activeDispose = null;
        }
      };

      const rebuildJointMarkers = (rootObj: THREE.Object3D) => {
        if (jointMarkers) {
          transformControls.detach();
          scene.remove(jointMarkers.group);
          jointMarkers.dispose();
          jointMarkers = null;
        }
        const jm = createJointMarkers(rootObj, currentRigType);
        jm.group.visible = showSkeleton || editJointsMode;
        scene.add(jm.group);
        jointMarkers = jm;
      };

      const applyActiveClip = (keepTimeFraction = false) => {
        if (!activeMixer || activeRestTransforms.size === 0) return;

        const prevFrac =
          keepTimeFraction && activeAction && currentClipDuration > 0
            ? (activeAction.time % currentClipDuration) / currentClipDuration
            : 0;

        const importedMatch = activeImportedClipId
          ? importedClips.find((item) => item.id === activeImportedClipId)
          : undefined;

        const clip = importedMatch
          ? importedMatch.clip
          : buildAnimationClip(
              currentPreset,
              activeRestTransforms,
              currentParams,
              currentRigType,
              currentAnimalId,
            );
        currentClipDuration = clip.duration;

        activeMixer.stopAllAction();
        const action = activeMixer.clipAction(clip);
        action.loop = THREE.LoopRepeat;
        action.enabled = true;
        action.setEffectiveWeight(1);
        action.time = prevFrac * clip.duration;
        action.timeScale = currentParams.speed;
        action.paused = !isPlaying || restPoseMode || editJointsMode;
        action.play();
        activeAction = action;
        activeMixer.update(0);
        emitPlayback(action.time);
      };

      const mountDemoAnimal = (animalId: ZooAnimalId) => {
        const meta = getZooAnimal(animalId);
        clearActiveModel();
        parsedUpload = null;
        customJoints = null;
        callbacksRef.current.onCustomJointsStateChange(false);
        currentStatsSource = 'demo';
        currentSpecies = meta.species;
        currentAnimalId = meta.id;
        currentRigType = meta.rigType;
        activeFileName = meta.fileSlug;

        const demo =
          meta.rigType === 'ave'
            ? createProceduralMacaw(textures, meta.id === 'arara_vermelha' ? 'vermelha' : 'azul')
            : meta.rigType === 'anfibio'
              ? createProceduralFrog()
              : meta.rigType === 'serpente'
                ? createProceduralSerpent()
                : meta.rigType === 'aquatico'
                  ? createProceduralAquatic(meta.id === 'boto_rosa' ? 'boto_rosa' : 'pirarucu')
                  : createProceduralQuadruped(meta.id);

        activeGroup = demo.group;
        activeRestTransforms = demo.restTransforms;
        activeDispose = demo.dispose;
        scene.add(demo.group);

        activeMixer = new THREE.AnimationMixer(demo.group);
        rebuildJointMarkers(demo.group);
        applyActiveClip(false);
        attachGizmoToJoint(null);

        callbacksRef.current.onStatsChange({
          name: `${meta.label} (Demonstração)`,
          source: 'demo',
          species: meta.species,
          animalId: meta.id,
          rigType: meta.rigType,
          meshes: demo.stats.meshes,
          vertices: demo.stats.vertices,
          triangles: demo.stats.triangles,
          hasNativeSkeleton: true,
          nativeClips: ANIMATION_PRESETS.filter((p) => p.species === meta.species).map(
            (p) => p.clipName,
          ),
          autoRigged: false,
          bonesCount: demo.boneList.length,
        });
        callbacksRef.current.onError(null);
      };

      const mountUploadedModel = (
        parsed: ParsedUploadedGlb,
        config: RigConfig,
        preserveTimeFrac?: number,
        overrideJoints?: CustomJointPositions | null,
      ) => {
        clearActiveModel();
        parsedUpload = parsed;
        currentStatsSource = 'upload';
        activeFileName = parsed.fileName;

        const rigged = buildAutoRiggedModel(
          parsed,
          config,
          overrideJoints ?? customJoints,
          currentSpecies,
          currentRigType,
        );
        activeGroup = rigged.group;
        activeRestTransforms = rigged.restTransforms;
        activeDispose = rigged.dispose;
        scene.add(rigged.group);

        activeMixer = new THREE.AnimationMixer(rigged.group);
        rebuildJointMarkers(rigged.group);
        applyActiveClip(false);

        if (restPoseMode || editJointsMode) {
          if (activeAction) activeAction.paused = true;
          applyNeutralRestPose();
        } else if (preserveTimeFrac !== undefined && activeAction && activeMixer) {
          activeAction.time = preserveTimeFrac * currentClipDuration;
          const wasPaused = activeAction.paused;
          activeAction.paused = false;
          activeMixer.update(0);
          activeAction.paused = wasPaused;
          if (jointMarkers && showSkeleton) jointMarkers.syncFromBones();
        }

        if (editJointsMode && selectedJoint) {
          attachGizmoToJoint(selectedJoint);
        }

        lastMeshStats = {
          meshes: rigged.stats.meshes,
          vertices: rigged.stats.vertices,
          triangles: rigged.stats.triangles,
          bonesCount: rigged.stats.bonesCount,
        };
        callbacksRef.current.onStatsChange({
          name: parsed.fileName,
          source: 'upload',
          species: currentSpecies,
          animalId: currentAnimalId,
          rigType: currentRigType,
          meshes: rigged.stats.meshes,
          vertices: rigged.stats.vertices,
          triangles: rigged.stats.triangles,
          hasNativeSkeleton: parsed.hasNativeSkeleton,
          nativeClips: parsed.nativeClips.map((c) => c.name || 'Clipe'),
          autoRigged: true,
          bonesCount: rigged.stats.bonesCount,
          fileSizeBytes: parsed.fileSizeBytes,
        });
        callbacksRef.current.onError(null);
      };

      const captureCustomJointsFromMarkers = (): CustomJointPositions => {
        const snapshot: CustomJointPositions = {};
        if (!jointMarkers) return snapshot;
        // Convert world marker positions back to activeGroup-local coordinates
        // (critical for amphibians whose rig group sits at y = -1.05).
        const offX = activeGroup ? activeGroup.position.x : 0;
        const offY = activeGroup ? activeGroup.position.y : 0;
        const offZ = activeGroup ? activeGroup.position.z : 0;
        jointMarkers.markerByName.forEach((marker, name) => {
          snapshot[name] = [
            marker.position.x - offX,
            marker.position.y - offY,
            marker.position.z - offZ,
          ];
        });
        if (snapshot.Spine) {
          snapshot.Root = [...snapshot.Spine];
        } else if (currentRigType === 'serpente') {
          const order = getSerpentJointOrder(currentRigConfig.serpentSegments);
          const midName = order[Math.floor(order.length / 2)];
          if (snapshot[midName]) {
            snapshot.Root = [...snapshot[midName]!];
          }
        }
        return snapshot;
      };

      // TransformControls drag events
      transformControls.addEventListener('dragging-changed', (event) => {
        const dragging = Boolean(event.value);
        isDraggingGizmo = dragging;
        controls.enabled = !dragging;

        if (!dragging && parsedUpload && currentStatsSource === 'upload' && jointMarkers) {
          // User dropped the joint: capture exact coordinates and re-skin after pointerUp settles
          const snapshot = captureCustomJointsFromMarkers();
          customJoints = snapshot;
          callbacksRef.current.onCustomJointsStateChange(true);
          queueMicrotask(() => {
            if (parsedUpload && currentStatsSource === 'upload') {
              mountUploadedModel(parsedUpload, currentRigConfig, undefined, snapshot);
            }
          });
        }
      });

      transformControls.addEventListener('objectChange', () => {
        if (!isDraggingGizmo || !selectedJoint || !jointMarkers) return;
        const activeMarker = jointMarkers.markerByName.get(selectedJoint);
        if (!activeMarker) return;

        // Mirror wing joints across X = 0 automatically when symmetry is enabled
        if (symmetryEnabled) {
          const mirrorName = MIRROR_JOINT_MAP[selectedJoint];
          if (mirrorName) {
            const mirrorMarker = jointMarkers.markerByName.get(mirrorName);
            if (mirrorMarker) {
              mirrorMarker.position.set(
                -activeMarker.position.x,
                activeMarker.position.y,
                activeMarker.position.z,
              );
            }
          }
        }

        // Fast 60fps preview of skeleton bone segments while dragging
        jointMarkers.syncLinesFromMarkers();
      });

      // Click-to-select joint spheres via Raycaster (ignoring orbit drags)
      let downX = 0;
      let downY = 0;
      const onPointerDown = (e: PointerEvent) => {
        downX = e.clientX;
        downY = e.clientY;
      };
      const onPointerUp = (e: PointerEvent) => {
        if (!editJointsMode || currentStatsSource !== 'upload' || !jointMarkers) return;
        if (isDraggingGizmo) return;
        const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
        if (moved > 6) return;

        const rect = renderer.domElement.getBoundingClientRect();
        _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        _raycaster.setFromCamera(_pointer, camera);

        const hits = _raycaster.intersectObjects(jointMarkers.hitMeshes, false);
        if (hits.length > 0) {
          const jName = hits[0].object.userData.jointName as JointName | undefined;
          if (jName) {
            attachGizmoToJoint(jName);
          }
        }
      };
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      // Controller API
      controllerRef.current = {
        loadGlbFile: async (file: File) => {
          try {
            callbacksRef.current.onError(null);
            customJoints = null;
            importedClips = [];
            activeImportedClipId = null;
            callbacksRef.current.onCustomJointsStateChange(false);
            const parsed = await parseGlbFile(file);
            mountUploadedModel(parsed, currentRigConfig, undefined, null);
          } catch (err) {
            console.error('Erro ao carregar GLB:', err);
            callbacksRef.current.onError(
              'Não foi possível ler este arquivo. Envie um modelo válido no formato .glb ou .gltf.',
            );
          }
        },
        restoreDemo: () => {
          editJointsMode = false;
          restPoseMode = false;
          importedClips = [];
          activeImportedClipId = null;
          mountDemoAnimal(currentAnimalId);
        },
        setSpecies: (species) => {
          if (species === currentSpecies) return;
          const defAnimal = getDefaultAnimalForSpecies(species);
          currentSpecies = species;
          currentAnimalId = defAnimal.id;
          currentRigType = defAnimal.rigType;
          selectedJoint = null;
          customJoints = null;
          importedClips = [];
          activeImportedClipId = null;
          callbacksRef.current.onCustomJointsStateChange(false);
          currentPreset = getDefaultPresetForSpecies(species);

          if (parsedUpload && currentStatsSource === 'upload') {
            mountUploadedModel(parsedUpload, currentRigConfig, undefined, null);
          } else {
            editJointsMode = false;
            restPoseMode = false;
            mountDemoAnimal(defAnimal.id);
          }
        },
        setAnimal: (animalId) => {
          const meta = getZooAnimal(animalId);
          const rigChanged = meta.rigType !== currentRigType;
          const speciesChanged = meta.species !== currentSpecies;
          currentSpecies = meta.species;
          currentAnimalId = meta.id;
          currentRigType = meta.rigType;
          if (speciesChanged) {
            currentPreset = getDefaultPresetForSpecies(meta.species);
          }
          if (rigChanged) {
            selectedJoint = null;
            customJoints = null;
            importedClips = [];
            activeImportedClipId = null;
            callbacksRef.current.onCustomJointsStateChange(false);
          }

          if (parsedUpload && currentStatsSource === 'upload') {
            if (rigChanged) {
              mountUploadedModel(parsedUpload, currentRigConfig, undefined, null);
            } else {
              applyActiveClip(false);
              callbacksRef.current.onStatsChange({
                name: parsedUpload.fileName,
                source: 'upload',
                species: currentSpecies,
                animalId: currentAnimalId,
                rigType: currentRigType,
                meshes: lastMeshStats.meshes,
                vertices: lastMeshStats.vertices,
                triangles: lastMeshStats.triangles,
                hasNativeSkeleton: parsedUpload.hasNativeSkeleton,
                nativeClips: parsedUpload.nativeClips.map((c) => c.name || 'Clipe'),
                autoRigged: true,
                bonesCount: lastMeshStats.bonesCount || activeRestTransforms.size,
                fileSizeBytes: parsedUpload.fileSizeBytes,
              });
            }
          } else {
            editJointsMode = false;
            restPoseMode = false;
            mountDemoAnimal(meta.id);
          }
        },
        setPreset: (preset) => {
          currentPreset = preset;
          activeImportedClipId = null;
          applyActiveClip(false);
        },
        setParams: (params) => {
          const needsRebake =
            !activeImportedClipId &&
            (Math.abs(params.amplitude - currentParams.amplitude) > 0.001 ||
              Math.abs(params.spread - currentParams.spread) > 0.001);
          currentParams = params;
          if (activeAction) {
            activeAction.timeScale = params.speed;
          }
          if (needsRebake) {
            applyActiveClip(true);
          }
        },
        setPlaying: (playing) => {
          isPlaying = playing;
          if (activeAction) {
            activeAction.paused = !playing || restPoseMode || editJointsMode;
          }
          emitPlayback();
        },
        scrubTo: (time) => {
          if (!activeAction || !activeMixer) return;
          const clamped = Math.max(0, Math.min(currentClipDuration, time));
          activeAction.time = clamped;
          const wasPaused = activeAction.paused;
          activeAction.paused = false;
          activeMixer.update(0);
          activeAction.paused = wasPaused;
          emitPlayback(clamped);
        },
        setCameraPreset: (camId) => {
          const target = CAMERA_PRESETS[camId];
          _targetCamPos.set(...target.pos);
          _targetLookAt.set(...target.target);
          camTransitionActive = true;
          if (isSoftwareGl) {
            camera.position.copy(_targetCamPos);
            controls.target.copy(_targetLookAt);
            controls.update();
            camTransitionActive = false;
          }
        },
        resetView: () => {
          const target = CAMERA_PRESETS.tres_quartos;
          _targetCamPos.set(...target.pos);
          _targetLookAt.set(...target.target);
          camTransitionActive = true;
          if (isSoftwareGl) {
            camera.position.copy(_targetCamPos);
            controls.target.copy(_targetLookAt);
            controls.update();
            camTransitionActive = false;
          }
        },
        setShowSkeleton: (show) => {
          showSkeleton = show;
          if (jointMarkers) {
            jointMarkers.group.visible = show || editJointsMode;
            if (jointMarkers.group.visible && !isDraggingGizmo) {
              jointMarkers.syncFromBones();
            }
          }
        },
        setRestPoseMode: (enabled) => {
          restPoseMode = enabled;
          if (enabled || editJointsMode) {
            if (activeAction) activeAction.paused = true;
            applyNeutralRestPose();
          } else if (activeAction) {
            activeAction.paused = !isPlaying;
            if (activeMixer) activeMixer.update(0);
            if (jointMarkers && showSkeleton) jointMarkers.syncFromBones();
          }
        },
        setEditJointsMode: (enabled) => {
          editJointsMode = enabled;
          if (enabled) {
            showSkeleton = true;
            restPoseMode = true;
            if (activeAction) activeAction.paused = true;
            applyNeutralRestPose();
            if (jointMarkers) {
              jointMarkers.group.visible = true;
              jointMarkers.syncFromBones();
            }
            if (currentStatsSource === 'upload') {
              const order = getSerpentJointOrder(currentRigConfig.serpentSegments);
              const defJoint: JointName =
                currentRigType === 'serpente' ? order[Math.floor(order.length / 2)] : 'Spine';
              attachGizmoToJoint(selectedJoint ?? defJoint);
            }
          } else {
            attachGizmoToJoint(null);
            if (jointMarkers) {
              jointMarkers.group.visible = showSkeleton;
            }
          }
        },
        setSelectedJoint: (joint) => {
          if (joint && !editJointsMode && currentStatsSource === 'upload') {
            editJointsMode = true;
            showSkeleton = true;
            restPoseMode = true;
            if (activeAction) activeAction.paused = true;
            applyNeutralRestPose();
            if (jointMarkers) jointMarkers.group.visible = true;
          }
          attachGizmoToJoint(joint);
        },
        setSymmetry: (enabled) => {
          symmetryEnabled = enabled;
        },
        centerMidlineJoints: () => {
          if (!parsedUpload || currentStatsSource !== 'upload' || !jointMarkers) return;
          const snap = captureCustomJointsFromMarkers();
          const midline: JointName[] = [
            'Root',
            'Spine',
            'Neck',
            'Head',
            'Tail',
            'TailFin',
            'DorsalFin',
            ...getSerpentJointOrder(currentRigConfig.serpentSegments),
          ];
          for (const mid of midline) {
            if (snap[mid]) snap[mid] = [0, snap[mid]![1], snap[mid]![2]];
          }
          customJoints = snap;
          callbacksRef.current.onCustomJointsStateChange(true);
          mountUploadedModel(parsedUpload, currentRigConfig, undefined, customJoints);
        },
        resetCustomJoints: () => {
          customJoints = null;
          callbacksRef.current.onCustomJointsStateChange(false);
          if (parsedUpload && currentStatsSource === 'upload') {
            mountUploadedModel(parsedUpload, currentRigConfig, undefined, null);
          }
        },
        setTheme: (theme) => {
          currentTheme = theme;
          const cfg = THEME_CONFIG[theme];
          (scene.background as THREE.Color).setHex(cfg.bg);
          (scene.fog as THREE.Fog).color.setHex(cfg.fog);
          hemiLight.color.setHex(cfg.hemiSky);
          hemiLight.groundColor.setHex(cfg.hemiGround);
          hemiLight.intensity = cfg.hemiIntensity;
          keyLight.color.setHex(cfg.keyColor);
          keyLight.intensity = cfg.keyIntensity;
          rimLight.color.setHex(cfg.rimColor);
          rimLight.intensity = cfg.rimIntensity;
          floorRingMat.color.setHex(cfg.floorTint);
          floorRingMat.opacity = cfg.floorRingOpacity;
          shadowMat.opacity = cfg.shadowOpacity;
        },
        applyRigConfig: (config) => {
          const orientationChanged =
            config.forwardAxis !== currentRigConfig.forwardAxis ||
            config.flipUp !== currentRigConfig.flipUp ||
            config.pitchDeg !== currentRigConfig.pitchDeg ||
            config.yawDeg !== currentRigConfig.yawDeg ||
            config.rollDeg !== currentRigConfig.rollDeg;

          // If user rotates the whole raw bird, reset custom 3D joint positions so they re-fit cleanly
          if (orientationChanged && customJoints) {
            customJoints = null;
            callbacksRef.current.onCustomJointsStateChange(false);
          }

          currentRigConfig = { ...config };
          if (parsedUpload && currentStatsSource === 'upload') {
            const frac =
              activeAction && currentClipDuration > 0
                ? (activeAction.time % currentClipDuration) / currentClipDuration
                : 0;
            mountUploadedModel(parsedUpload, currentRigConfig, frac, customJoints);
          }
        },
        setSerpentSegments: (nextCount: number) => {
          const clamped = clampSerpentSegments(nextCount);
          const prevCount = clampSerpentSegments(currentRigConfig.serpentSegments);
          if (clamped === prevCount) return;

          if (currentRigType === 'serpente' && jointMarkers) {
            const currentSnap = customJoints ?? captureCustomJointsFromMarkers();
            const resampled = resampleSerpentCustomJoints(currentSnap, prevCount, clamped);
            if (resampled) {
              customJoints = resampled;
              callbacksRef.current.onCustomJointsStateChange(true);
            }
          }

          currentRigConfig = { ...currentRigConfig, serpentSegments: clamped };
          if (parsedUpload && currentStatsSource === 'upload' && currentRigType === 'serpente') {
            mountUploadedModel(parsedUpload, currentRigConfig, undefined, customJoints);
          }
        },
        detectWithAi: async (): Promise<AiDetectionResult> => {
          if (!activeGroup) throw new Error('Nenhum modelo 3D carregado.');

          const prevMarkers = jointMarkers ? jointMarkers.group.visible : false;
          const prevGizmo = transformHelper.visible;
          const prevFloor = floorRing.visible;
          const prevShadow = contactShadow.visible;
          const prevBg = scene.background;
          const prevFog = scene.fog;
          const prevSize = new THREE.Vector2();
          renderer.getSize(prevSize);
          const prevPixelRatio = renderer.getPixelRatio();

          const savedBones: { bone: THREE.Object3D; pos: THREE.Vector3; quat: THREE.Quaternion }[] =
            [];
          activeRestTransforms.forEach((rest, name) => {
            const bone = activeGroup?.getObjectByName(name);
            if (bone) {
              savedBones.push({
                bone,
                pos: bone.position.clone(),
                quat: bone.quaternion.clone(),
              });
              bone.position.copy(rest.position);
              bone.quaternion.copy(rest.quaternion);
            }
          });
          activeGroup.updateMatrixWorld(true);

          const modelMeshes: THREE.Mesh[] = [];
          activeGroup.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) modelMeshes.push(obj as THREE.Mesh);
          });

          const computeMeshesBox = (meshes: THREE.Mesh[]): THREE.Box3 => {
            const b = new THREE.Box3();
            const v = new THREE.Vector3();
            for (const m of meshes) {
              const pos = m.geometry?.attributes?.position as THREE.BufferAttribute | undefined;
              if (!pos || pos.count === 0) continue;
              const stride = Math.max(1, Math.floor(pos.count / 1200));
              for (let i = 0; i < pos.count; i += stride) {
                v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
                b.expandByPoint(v);
              }
            }
            return b.isEmpty() ? new THREE.Box3().setFromObject(activeGroup!) : b;
          };

          const box = computeMeshesBox(modelMeshes);
          const center = box.getCenter(new THREE.Vector3());
          const size = box.getSize(new THREE.Vector3());
          const halfSize = Math.max(size.x, size.y, size.z, 0.5) * 0.58;
          const dist = halfSize * 4.2;

          interface OrthoBasis {
            right: THREE.Vector3;
            up: THREE.Vector3;
            forward: THREE.Vector3;
          }

          const captureSize = 512;
          const orthoCam = new THREE.OrthographicCamera(
            -halfSize,
            halfSize,
            halfSize,
            -halfSize,
            0.05,
            dist * 4,
          );

          const renderOrthoView = (
            pos: [number, number, number],
            upVec: [number, number, number],
          ): { base64: string; basis: OrthoBasis } => {
            orthoCam.position.set(center.x + pos[0], center.y + pos[1], center.z + pos[2]);
            orthoCam.up.set(upVec[0], upVec[1], upVec[2]);
            orthoCam.lookAt(center);
            orthoCam.updateMatrixWorld(true);
            orthoCam.updateProjectionMatrix();

            const right = new THREE.Vector3().setFromMatrixColumn(orthoCam.matrixWorld, 0).normalize();
            const up = new THREE.Vector3().setFromMatrixColumn(orthoCam.matrixWorld, 1).normalize();
            const forward = new THREE.Vector3()
              .setFromMatrixColumn(orthoCam.matrixWorld, 2)
              .negate()
              .normalize();

            renderer.render(scene, orthoCam);
            const dataUrl = renderer.domElement.toDataURL('image/jpeg', 0.84);
            return { base64: dataUrl, basis: { right, up, forward } };
          };

          let topCap: { base64: string; basis: OrthoBasis };
          let sideCap: { base64: string; basis: OrthoBasis };
          let frontCap: { base64: string; basis: OrthoBasis };

          try {
            if (jointMarkers) jointMarkers.group.visible = false;
            transformHelper.visible = false;
            floorRing.visible = false;
            contactShadow.visible = false;
            scene.background = new THREE.Color(0xeef0f4);
            scene.fog = null;

            renderer.setPixelRatio(1);
            renderer.setSize(captureSize, captureSize, false);

            topCap = renderOrthoView([0, dist, 0], [0, 0, -1]);
            sideCap = renderOrthoView([dist, 0, 0], [0, 1, 0]);
            frontCap = renderOrthoView([0, 0, dist], [0, 1, 0]);
          } finally {
            renderer.setPixelRatio(prevPixelRatio);
            renderer.setSize(prevSize.x, prevSize.y, false);
            scene.background = prevBg;
            scene.fog = prevFog;
            floorRing.visible = prevFloor;
            contactShadow.visible = prevShadow;
            if (jointMarkers) jointMarkers.group.visible = prevMarkers;
            transformHelper.visible = prevGizmo;
            renderer.render(scene, camera);
          }

          const response = await fetch('/api/detect-animal', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              top: { mimeType: 'image/jpeg', data: topCap.base64 },
              side: { mimeType: 'image/jpeg', data: sideCap.base64 },
              front: { mimeType: 'image/jpeg', data: frontCap.base64 },
              modelName: activeFileName,
            }),
          });

          const payload = (await response.json()) as AiDetectionResult & { error?: string };
          if (!response.ok) {
            throw new Error(payload?.error || 'Falha ao consultar a IA para detectar o animal.');
          }

          // Compute group-local custom joints from projected 2D keypoints (only mutate upload rig!)
          const restoreBones = () => {
            for (const item of savedBones) {
              item.bone.position.copy(item.pos);
              item.bone.quaternion.copy(item.quat);
            }
            activeGroup?.updateMatrixWorld(true);
          };

          if (parsedUpload && currentStatsSource === 'upload') {
            const targetMeta = getZooAnimal(payload.animalId);
            const rigChanged = targetMeta.rigType !== currentRigType;
            currentSpecies = targetMeta.species;
            currentAnimalId = targetMeta.id;
            currentRigType = targetMeta.rigType;
            currentPreset = getDefaultPresetForSpecies(targetMeta.species);

            if (targetMeta.rigType === 'serpente') {
              const targetCount = clampSerpentSegments(
                payload.recommendedSerpentSegments ??
                  (payload.pose === 'enrolado' ? 16 : 10),
              );
              currentRigConfig = { ...currentRigConfig, serpentSegments: targetCount };
            }

            // If AI changed the rig archetype (e.g. ave -> serpente), remount first so
            // normalization scale and floor offset match the new skeleton before raycasting.
            let projGroup = activeGroup;
            let projMeshes = modelMeshes;
            let projCenter = center;
            let projHalfSize = halfSize;
            let projDist = dist;
            let projTopBasis = topCap.basis;
            let projSideBasis = sideCap.basis;

            if (rigChanged) {
              importedClips = [];
              activeImportedClipId = null;
              mountUploadedModel(parsedUpload, currentRigConfig, undefined, null);
              if (activeGroup) {
                activeGroup.updateMatrixWorld(true);
                projGroup = activeGroup;
                const nextMeshes: THREE.Mesh[] = [];
                activeGroup.traverse((obj) => {
                  if ((obj as THREE.Mesh).isMesh) nextMeshes.push(obj as THREE.Mesh);
                });
                projMeshes = nextMeshes;
                const nb = computeMeshesBox(nextMeshes);
                projCenter = nb.getCenter(new THREE.Vector3());
                const ns = nb.getSize(new THREE.Vector3());
                projHalfSize = Math.max(ns.x, ns.y, ns.z, 0.5) * 0.58;
                projDist = projHalfSize * 4.2;

                const makeBasis = (
                  pos: [number, number, number],
                  upVec: [number, number, number],
                ): OrthoBasis => {
                  orthoCam.left = -projHalfSize;
                  orthoCam.right = projHalfSize;
                  orthoCam.top = projHalfSize;
                  orthoCam.bottom = -projHalfSize;
                  orthoCam.position.set(
                    projCenter.x + pos[0],
                    projCenter.y + pos[1],
                    projCenter.z + pos[2],
                  );
                  orthoCam.up.set(upVec[0], upVec[1], upVec[2]);
                  orthoCam.lookAt(projCenter);
                  orthoCam.updateMatrixWorld(true);
                  return {
                    right: new THREE.Vector3().setFromMatrixColumn(orthoCam.matrixWorld, 0).normalize(),
                    up: new THREE.Vector3().setFromMatrixColumn(orthoCam.matrixWorld, 1).normalize(),
                    forward: new THREE.Vector3()
                      .setFromMatrixColumn(orthoCam.matrixWorld, 2)
                      .negate()
                      .normalize(),
                  };
                };
                projTopBasis = makeBasis([0, projDist, 0], [0, 0, -1]);
                projSideBasis = makeBasis([projDist, 0, 0], [0, 1, 0]);
              }
            }

            const raycastOnProj = (
              pt: NormalizedPoint2D,
              basis: OrthoBasis,
            ): [number, number, number] => {
              const ndcX = pt.x * 2 - 1;
              const ndcY = 1 - pt.y * 2;
              const origin = projCenter
                .clone()
                .addScaledVector(basis.right, ndcX * projHalfSize)
                .addScaledVector(basis.up, ndcY * projHalfSize)
                .addScaledVector(basis.forward, -projDist);

              _raycaster.set(origin, basis.forward);
              const hits = _raycaster.intersectObjects(projMeshes, false);
              if (hits.length >= 2) {
                const first = hits[0].point;
                const last = hits[hits.length - 1].point;
                return [
                  (first.x + last.x) * 0.5,
                  (first.y + last.y) * 0.5,
                  (first.z + last.z) * 0.5,
                ];
              }
              if (hits.length === 1) {
                return [hits[0].point.x, hits[0].point.y, hits[0].point.z];
              }
              const planePt = origin.clone().addScaledVector(basis.forward, projDist);
              return [planePt.x, planePt.y, planePt.z];
            };

            const groupOff = projGroup.position.clone();
            const toLocal = (w: [number, number, number]): [number, number, number] => [
              w[0] - groupOff.x,
              w[1] - groupOff.y,
              w[2] - groupOff.z,
            ];

            if (targetMeta.rigType === 'serpente') {
              const targetCount = clampSerpentSegments(currentRigConfig.serpentSegments);

              if (payload.serpentPathTop && payload.serpentPathTop.length >= 2) {
                const rawWorld = payload.serpentPathTop.map((pt) =>
                  raycastOnProj(pt, projTopBasis),
                );
                const resampledWorld = resamplePolyline3D(rawWorld, targetCount);
                const order = getSerpentJointOrder(targetCount);
                const nextJoints: CustomJointPositions = {};
                for (let i = 0; i < order.length; i++) {
                  nextJoints[order[i]] = toLocal(resampledWorld[i]);
                }
                const mid = order[Math.floor(order.length / 2)];
                nextJoints.Root = [...nextJoints[mid]!];
                customJoints = nextJoints;
                callbacksRef.current.onCustomJointsStateChange(true);
              } else {
                customJoints = null;
                callbacksRef.current.onCustomJointsStateChange(false);
              }
            } else {
              const projected: CustomJointPositions = {};
              const topP = payload.topPoints;
              const sideP = payload.sidePoints;
              const pickPair = (tPt?: NormalizedPoint2D, sPt?: NormalizedPoint2D) => {
                if (tPt) {
                  const tw = raycastOnProj(tPt, projTopBasis);
                  if (sPt) {
                    const sw = raycastOnProj(sPt, projSideBasis);
                    return toLocal([tw[0], sw[1], (tw[2] + sw[2]) * 0.5]);
                  }
                  return toLocal(tw);
                }
                if (sPt) return toLocal(raycastOnProj(sPt, projSideBasis));
                return undefined;
              };

              const headPos = pickPair(topP?.head, sideP?.head);
              const neckPos = pickPair(topP?.neck, sideP?.neck);
              const spinePos = pickPair(topP?.spine, sideP?.spine);
              const tailPos = pickPair(topP?.tail, sideP?.tail);

              if (spinePos) {
                projected.Spine = spinePos;
                projected.Root = [...spinePos];
              }
              if (headPos) projected.Head = headPos;
              if (tailPos) projected.Tail = tailPos;
              if (neckPos && (targetMeta.rigType === 'ave' || targetMeta.rigType === 'quadrupede')) {
                projected.Neck = neckPos;
              }
              if (targetMeta.rigType === 'ave') {
                if (topP?.wingL) projected.WingL_Tip = toLocal(raycastOnProj(topP.wingL, projTopBasis));
                if (topP?.wingR) projected.WingR_Tip = toLocal(raycastOnProj(topP.wingR, projTopBasis));
              } else if (targetMeta.rigType === 'aquatico') {
                if (topP?.finL) projected.FinL = toLocal(raycastOnProj(topP.finL, projTopBasis));
                if (topP?.finR) projected.FinR = toLocal(raycastOnProj(topP.finR, projTopBasis));
                if (sideP?.dorsalFin) projected.DorsalFin = toLocal(raycastOnProj(sideP.dorsalFin, projSideBasis));
              }

              // Keep auto-rig defaults when AI only returned sparse points so nothing collapses
              const countPlaced = Object.keys(projected).length;
              if (countPlaced >= 3) {
                customJoints = projected;
                callbacksRef.current.onCustomJointsStateChange(true);
              } else {
                customJoints = null;
                callbacksRef.current.onCustomJointsStateChange(false);
              }
            }

            mountUploadedModel(parsedUpload, currentRigConfig, undefined, customJoints);
          } else {
            restoreBones();
          }

          return payload;
        },
        importReferenceGlb: async (file: File): Promise<ImportedClipSummary[]> => {
          if (!activeGroup || activeRestTransforms.size === 0) {
            throw new Error('Nenhum modelo pronto para receber a animação.');
          }
          const parsedRef = await parseGlbFile(file);
          const result = retargetReferenceGlbClips(
            parsedRef,
            activeGroup,
            activeRestTransforms,
            currentRigType,
          );
          importedClips = result.clips;
          activeImportedClipId = result.clips[0]?.id ?? null;
          restPoseMode = false;
          editJointsMode = false;
          isPlaying = true;
          applyActiveClip(false);
          return importedClips.map((c) => ({
            id: c.id,
            label: c.label,
            sourceName: c.sourceName,
            duration: c.clip.duration,
            mappedBones: c.mappedBones,
          }));
        },
        selectImportedClip: (id: string | null) => {
          if (id === null) {
            activeImportedClipId = null;
            applyActiveClip(false);
            return;
          }
          const exists = importedClips.some((c) => c.id === id);
          if (!exists) return;
          activeImportedClipId = id;
          restPoseMode = false;
          editJointsMode = false;
          isPlaying = true;
          applyActiveClip(false);
        },
        clearImportedClips: () => {
          importedClips = [];
          activeImportedClipId = null;
          applyActiveClip(false);
        },
        getProjectData: (): SavedRigProject => ({
          version: 1,
          species: currentSpecies,
          animalId: currentAnimalId,
          modelName: activeFileName,
          rigConfig: { ...currentRigConfig },
          customJoints: customJoints ? { ...customJoints } : null,
          params: { ...currentParams },
        }),
        applyProjectData: (project: SavedRigProject) => {
          const targetAnimal = project.animalId
            ? getZooAnimal(project.animalId)
            : getDefaultAnimalForSpecies(project.species);
          currentSpecies = targetAnimal.species;
          currentAnimalId = targetAnimal.id;
          currentRigType = targetAnimal.rigType;
          currentRigConfig = { ...DEFAULT_RIG_CONFIG, ...project.rigConfig };
          currentParams = { ...project.params };
          customJoints = project.customJoints ? { ...project.customJoints } : null;
          callbacksRef.current.onCustomJointsStateChange(Boolean(customJoints));
          currentPreset = getDefaultPresetForSpecies(currentSpecies);

          if (parsedUpload && currentStatsSource === 'upload') {
            mountUploadedModel(parsedUpload, currentRigConfig, undefined, customJoints);
          } else {
            mountDemoAnimal(currentAnimalId);
          }
        },
        exportGlb: async (exportAllClips) => {
          if (!activeGroup) throw new Error('Nenhum modelo 3D carregado.');
          const prevVisible = jointMarkers ? jointMarkers.group.visible : false;
          const prevGizmo = transformHelper.visible;
          if (jointMarkers) jointMarkers.group.visible = false;
          transformHelper.visible = false;

          const prevTime = activeAction ? activeAction.time : 0;
          const wasPaused = activeAction ? activeAction.paused : false;

          const savedBones: { bone: THREE.Object3D; pos: THREE.Vector3; quat: THREE.Quaternion }[] =
            [];
          activeRestTransforms.forEach((rest, name) => {
            const bone = activeGroup?.getObjectByName(name);
            if (bone) {
              savedBones.push({
                bone,
                pos: bone.position.clone(),
                quat: bone.quaternion.clone(),
              });
              bone.position.copy(rest.position);
              bone.quaternion.copy(rest.quaternion);
            }
          });
          activeGroup.updateMatrixWorld(true);

          const activeImported = activeImportedClipId
            ? importedClips.find((c) => c.id === activeImportedClipId)
            : undefined;

          const clips = exportAllClips
            ? [
                ...buildAllAnimationClips(
                  activeRestTransforms,
                  currentParams,
                  currentSpecies,
                  currentRigType,
                  currentAnimalId,
                ),
                ...importedClips.map((c) => c.clip),
              ]
            : [
                activeImported
                  ? activeImported.clip
                  : buildAnimationClip(
                      currentPreset,
                      activeRestTransforms,
                      currentParams,
                      currentRigType,
                      currentAnimalId,
                    ),
              ];

          try {
            const result = await exportModelToGlb(activeGroup, clips, activeFileName);
            return result;
          } finally {
            for (const item of savedBones) {
              item.bone.position.copy(item.pos);
              item.bone.quaternion.copy(item.quat);
            }
            activeGroup.updateMatrixWorld(true);
            if (jointMarkers) jointMarkers.group.visible = prevVisible;
            transformHelper.visible = prevGizmo;
            if (activeAction) {
              activeAction.time = prevTime;
              activeAction.paused = wasPaused;
            }
          }
        },
      };

      mountDemoAnimal('arara_azul');

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      const handleResize = () => {
        if (!container) return;
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', handleResize);

      let disposed = false;
      let frameId = 0;
      let lastTime = performance.now();
      let uiTickAccum = 0;

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const tick = () => {
        if (disposed) return;
        const now = performance.now();
        const dt = Math.min((now - lastTime) * 0.001, 0.05);
        lastTime = now;

        if (camTransitionActive) {
          const factor = 1 - Math.exp(-7.5 * dt);
          camera.position.lerp(_targetCamPos, factor);
          controls.target.lerp(_targetLookAt, factor);
          if (
            camera.position.distanceToSquared(_targetCamPos) < 0.0004 &&
            controls.target.distanceToSquared(_targetLookAt) < 0.0004
          ) {
            camera.position.copy(_targetCamPos);
            controls.target.copy(_targetLookAt);
            camTransitionActive = false;
          }
        }

        if (activeMixer && !restPoseMode && !editJointsMode) {
          activeMixer.update(dt);
        }

        if (jointMarkers && jointMarkers.group.visible && !isDraggingGizmo) {
          jointMarkers.syncFromBones();
        }

        if (activeGroup) {
          const rootBone = activeGroup.getObjectByName('Root');
          const restRootY = activeRestTransforms.get('Root')?.position.y ?? 0;
          const yOff = rootBone ? rootBone.position.y : 0;
          const baseOp = THEME_CONFIG[currentTheme].shadowOpacity;

          if (currentSpecies === 'ave') {
            const heightFactor = THREE.MathUtils.clamp((yOff + 1.15) / 1.65, 0, 1);
            const scaleFactor = THREE.MathUtils.lerp(0.54, 1.08, heightFactor);
            contactShadow.scale.set(scaleFactor, 1, scaleFactor);
            shadowMat.opacity = THREE.MathUtils.lerp(
              Math.min(0.85, baseOp * 1.45),
              baseOp * 0.65,
              heightFactor,
            );
          } else if (currentSpecies === 'peixe') {
            contactShadow.scale.set(0.86, 1, 0.56);
            shadowMat.opacity = baseOp * 0.45;
          } else {
            const heightFactor = THREE.MathUtils.clamp((yOff - restRootY) / 1.35, 0, 1);
            const scaleFactor = THREE.MathUtils.lerp(
              currentRigType === 'serpente' ? 0.96 : 0.72,
              0.4,
              heightFactor,
            );
            contactShadow.scale.set(scaleFactor, 1, scaleFactor);
            shadowMat.opacity = THREE.MathUtils.lerp(
              Math.min(0.82, baseOp * 1.35),
              baseOp * 0.42,
              heightFactor,
            );
          }
        }

        controls.update();
        renderer.render(scene, camera);

        if (isPlaying && !restPoseMode && !editJointsMode && activeAction) {
          uiTickAccum += dt;
          if (uiTickAccum >= 0.085) {
            uiTickAccum = 0;
            const modTime =
              currentClipDuration > 0 ? activeAction.time % currentClipDuration : 0;
            emitPlayback(modTime);
          }
        }

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      if (isSoftwareGl) {
        frameId = window.setTimeout(tick, 16);
      } else {
        frameId = requestAnimationFrame(tick);
      }

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        window.removeEventListener('resize', handleResize);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
        clearActiveModel();
        transformControls.dispose();
        scene.remove(transformHelper);
        textures.dispose();
        floorGeo.dispose();
        floorRingMat.dispose();
        shadowGeo.dispose();
        shadowMat.dispose();
        envRT.dispose();
        controls.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }, []);

    return (
      <div className="relative h-full w-full select-none">
        <div ref={containerRef} className="h-full w-full" />
        {contextLost && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#e7e9ee] px-6 text-center">
            <div className="max-w-sm">
              <h2 className="text-base font-semibold text-zinc-900">
                Contexto gráfico reiniciado
              </h2>
              <p className="mt-1.5 text-sm text-zinc-600">
                Aguarde alguns segundos ou recarregue a página para retomar a visualização 3D.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  },
);
