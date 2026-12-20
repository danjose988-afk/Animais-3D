export type SpeciesId = 'ave' | 'anfibio' | 'mamifero' | 'reptil' | 'peixe';

export type RigArchetype = 'ave' | 'anfibio' | 'quadrupede' | 'serpente' | 'aquatico';

export type AnimalOrigin = 'brasil' | 'outros';

export type ZooAnimalId =
  | 'arara_azul'
  | 'arara_vermelha'
  | 'perereca'
  | 'lobo_guara'
  | 'onca_pintada'
  | 'capivara'
  | 'elefante'
  | 'girafa'
  | 'leao'
  | 'jacare'
  | 'sucuri'
  | 'pirarucu'
  | 'boto_rosa';

export interface ZooAnimalMeta {
  id: ZooAnimalId;
  label: string;
  species: SpeciesId;
  rigType: RigArchetype;
  origin: AnimalOrigin;
  fileSlug: string;
}

export const SPECIES_LABELS: Record<SpeciesId, string> = {
  ave: 'Ave',
  anfibio: 'Anfíbio',
  mamifero: 'Mamífero',
  reptil: 'Réptil',
  peixe: 'Peixe',
};

export const ZOO_ANIMALS: ZooAnimalMeta[] = [
  // Aves
  { id: 'arara_azul', label: 'Arara-azul', species: 'ave', rigType: 'ave', origin: 'brasil', fileSlug: 'Arara_Azul' },
  { id: 'arara_vermelha', label: 'Arara-vermelha', species: 'ave', rigType: 'ave', origin: 'brasil', fileSlug: 'Arara_Vermelha' },
  // Anfíbios
  { id: 'perereca', label: 'Perereca', species: 'anfibio', rigType: 'anfibio', origin: 'brasil', fileSlug: 'Perereca' },
  // Mamíferos — Fauna brasileira
  { id: 'lobo_guara', label: 'Lobo-guará', species: 'mamifero', rigType: 'quadrupede', origin: 'brasil', fileSlug: 'Lobo_Guara' },
  { id: 'onca_pintada', label: 'Onça-pintada', species: 'mamifero', rigType: 'quadrupede', origin: 'brasil', fileSlug: 'Onca_Pintada' },
  { id: 'capivara', label: 'Capivara', species: 'mamifero', rigType: 'quadrupede', origin: 'brasil', fileSlug: 'Capivara' },
  // Mamíferos — Outros zoológicos
  { id: 'elefante', label: 'Elefante', species: 'mamifero', rigType: 'quadrupede', origin: 'outros', fileSlug: 'Elefante' },
  { id: 'girafa', label: 'Girafa', species: 'mamifero', rigType: 'quadrupede', origin: 'outros', fileSlug: 'Girafa' },
  { id: 'leao', label: 'Leão', species: 'mamifero', rigType: 'quadrupede', origin: 'outros', fileSlug: 'Leao' },
  // Répteis — Fauna brasileira
  { id: 'jacare', label: 'Jacaré', species: 'reptil', rigType: 'quadrupede', origin: 'brasil', fileSlug: 'Jacare' },
  { id: 'sucuri', label: 'Sucuri', species: 'reptil', rigType: 'serpente', origin: 'brasil', fileSlug: 'Sucuri' },
  // Peixes & Aquáticos — Fauna brasileira
  { id: 'pirarucu', label: 'Pirarucu', species: 'peixe', rigType: 'aquatico', origin: 'brasil', fileSlug: 'Pirarucu' },
  { id: 'boto_rosa', label: 'Boto-cor-de-rosa', species: 'peixe', rigType: 'aquatico', origin: 'brasil', fileSlug: 'Boto_Rosa' },
];

export function getDefaultAnimalForSpecies(species: SpeciesId): ZooAnimalMeta {
  return ZOO_ANIMALS.find((a) => a.species === species) ?? ZOO_ANIMALS[0];
}

export function getZooAnimal(id: ZooAnimalId): ZooAnimalMeta {
  return ZOO_ANIMALS.find((a) => a.id === id) ?? ZOO_ANIMALS[0];
}

export type AnimationPresetId =
  | 'voo'
  | 'planar'
  | 'pairar'
  | 'mergulho'
  | 'repouso'
  | 'pousar'
  | 'chao'
  | 'comer'
  | 'beber'
  | 'decolar'
  | 'anf_parado'
  | 'anf_pular'
  | 'anf_andar'
  | 'anf_nadar'
  | 'anf_comer'
  | 'mam_parado'
  | 'mam_andar'
  | 'mam_correr'
  | 'mam_comer'
  | 'mam_beber'
  | 'mam_deitar'
  | 'rep_parado'
  | 'rep_enrolada'
  | 'rep_alerta'
  | 'rep_rastejar'
  | 'rep_beber'
  | 'rep_bote'
  | 'rep_nadar'
  | 'rep_comer'
  | 'pei_nadar'
  | 'pei_rapido'
  | 'pei_virar'
  | 'pei_parado';

export type CameraPresetId = 'tres_quartos' | 'frente' | 'topo' | 'lateral';

export type StudioThemeId = 'claro' | 'escuro' | 'ceu';

export type DockTabId = 'animar' | 'rig' | 'camera' | 'exportar';

export type RigSubTabId = 'pontos' | 'alinhar' | 'asas' | 'corpo';

export type ForwardAxis = '+z' | '-z' | '+x' | '-x';

export type BirdJointName =
  | 'Root'
  | 'Spine'
  | 'Neck'
  | 'Head'
  | 'Tail'
  | 'WingL_Shoulder'
  | 'WingL_Elbow'
  | 'WingL_Tip'
  | 'WingR_Shoulder'
  | 'WingR_Elbow'
  | 'WingR_Tip';

export type AmphibianJointName =
  | 'Root'
  | 'Spine'
  | 'Neck'
  | 'Head'
  | 'Tail'
  | 'ArmL_Shoulder'
  | 'ArmL_Elbow'
  | 'ArmL_Hand'
  | 'ArmR_Shoulder'
  | 'ArmR_Elbow'
  | 'ArmR_Hand'
  | 'LegL_Hip'
  | 'LegL_Knee'
  | 'LegL_Foot'
  | 'LegR_Hip'
  | 'LegR_Knee'
  | 'LegR_Foot';

export type SerpentJointName =
  | 'Root'
  | 'Head'
  | 'Tail1'
  | 'Tail2'
  | `Spine${number}`;

export type FishJointName =
  | 'Root'
  | 'Head'
  | 'Spine'
  | 'Tail1'
  | 'Tail2'
  | 'TailFin'
  | 'FinL'
  | 'FinR'
  | 'DorsalFin';

export type JointName = BirdJointName | AmphibianJointName | SerpentJointName | FishJointName;

export type CustomJointPositions = Partial<Record<JointName, [number, number, number]>>;

export const MIN_SERPENT_SEGMENTS = 5;
export const MAX_SERPENT_SEGMENTS = 30;
export const DEFAULT_SERPENT_SEGMENTS = 7;

export const JOINT_LABELS: Record<string, string> = {
  Root: 'Centro (Raiz)',
  Spine: 'Corpo',
  Neck: 'Pescoço',
  Head: 'Cabeça',
  Tail: 'Cauda',
  WingL_Shoulder: 'Ombro Esq.',
  WingL_Elbow: 'Cotovelo Esq.',
  WingL_Tip: 'Ponta Esq.',
  WingR_Shoulder: 'Ombro Dir.',
  WingR_Elbow: 'Cotovelo Dir.',
  WingR_Tip: 'Ponta Dir.',
  ArmL_Shoulder: 'Ombro Esq.',
  ArmL_Elbow: 'Cotovelo Esq.',
  ArmL_Hand: 'Mão Esq.',
  ArmR_Shoulder: 'Ombro Dir.',
  ArmR_Elbow: 'Cotovelo Dir.',
  ArmR_Hand: 'Mão Dir.',
  LegL_Hip: 'Quadril Esq.',
  LegL_Knee: 'Joelho Esq.',
  LegL_Foot: 'Pé Esq.',
  LegR_Hip: 'Quadril Dir.',
  LegR_Knee: 'Joelho Dir.',
  LegR_Foot: 'Pé Dir.',
  Spine1: 'Tronco 1',
  Spine2: 'Tronco 2',
  Spine3: 'Tronco 3',
  Spine4: 'Tronco 4',
  Tail1: 'Cauda 1',
  Tail2: 'Cauda 2',
  TailFin: 'Nadadeira caudal',
  FinL: 'Nadadeira Esq.',
  FinR: 'Nadadeira Dir.',
  DorsalFin: 'Dorsal',
};

export function getJointLabel(name: JointName): string {
  const known = JOINT_LABELS[name];
  if (known) return known;
  if (name.startsWith('Spine')) {
    return `Tronco ${name.slice(5)}`;
  }
  return name;
}

export const BIRD_JOINT_ORDER: JointName[] = [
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
];

export const AMPHIBIAN_JOINT_ORDER: JointName[] = [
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
];

export const QUADRUPED_JOINT_ORDER: JointName[] = [
  'Spine',
  'Neck',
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
];

export function clampSerpentSegments(count?: number): number {
  const n = Math.round(count ?? DEFAULT_SERPENT_SEGMENTS);
  if (!Number.isFinite(n)) return DEFAULT_SERPENT_SEGMENTS;
  return Math.max(MIN_SERPENT_SEGMENTS, Math.min(MAX_SERPENT_SEGMENTS, n));
}

export function getSerpentJointOrder(count = DEFAULT_SERPENT_SEGMENTS): JointName[] {
  const total = clampSerpentSegments(count);
  const spineCount = Math.max(2, total - 3);
  const out: JointName[] = ['Head'];
  for (let i = 1; i <= spineCount; i++) {
    out.push(`Spine${i}` as JointName);
  }
  out.push('Tail1', 'Tail2');
  return out;
}

export const SERPENT_JOINT_ORDER: JointName[] = getSerpentJointOrder(DEFAULT_SERPENT_SEGMENTS);

export const AQUATIC_JOINT_ORDER: JointName[] = [
  'Head',
  'Spine',
  'DorsalFin',
  'FinL',
  'FinR',
  'Tail1',
  'Tail2',
  'TailFin',
];

export function getJointOrderForRig(
  rigType: RigArchetype,
  serpentSegments = DEFAULT_SERPENT_SEGMENTS,
): JointName[] {
  if (rigType === 'ave') return BIRD_JOINT_ORDER;
  if (rigType === 'anfibio') return AMPHIBIAN_JOINT_ORDER;
  if (rigType === 'quadrupede') return QUADRUPED_JOINT_ORDER;
  if (rigType === 'serpente') return getSerpentJointOrder(serpentSegments);
  return AQUATIC_JOINT_ORDER;
}

export const MIRROR_JOINT_MAP: Partial<Record<JointName, JointName>> = {
  WingL_Shoulder: 'WingR_Shoulder',
  WingL_Elbow: 'WingR_Elbow',
  WingL_Tip: 'WingR_Tip',
  WingR_Shoulder: 'WingL_Shoulder',
  WingR_Elbow: 'WingL_Elbow',
  WingR_Tip: 'WingL_Tip',
  ArmL_Shoulder: 'ArmR_Shoulder',
  ArmL_Elbow: 'ArmR_Elbow',
  ArmL_Hand: 'ArmR_Hand',
  ArmR_Shoulder: 'ArmL_Shoulder',
  ArmR_Elbow: 'ArmL_Elbow',
  ArmR_Hand: 'ArmL_Hand',
  LegL_Hip: 'LegR_Hip',
  LegL_Knee: 'LegR_Knee',
  LegL_Foot: 'LegR_Foot',
  LegR_Hip: 'LegL_Hip',
  LegR_Knee: 'LegL_Knee',
  LegR_Foot: 'LegL_Foot',
  FinL: 'FinR',
  FinR: 'FinL',
};

export function isLeftLimbJoint(name: JointName): boolean {
  return (
    name.startsWith('WingL_') ||
    name.startsWith('ArmL_') ||
    name.startsWith('LegL_') ||
    name === 'FinL'
  );
}

export function isRightLimbJoint(name: JointName): boolean {
  return (
    name.startsWith('WingR_') ||
    name.startsWith('ArmR_') ||
    name.startsWith('LegR_') ||
    name === 'FinR'
  );
}

export interface RigConfig {
  wingStart: number;
  elbowPos: number;
  tipPos: number;
  blendWidth: number;
  wingYOffset: number;
  wingZOffset: number;
  wingDihedralDeg: number;
  wingSweepDeg: number;
  tailStart: number;
  tailYOffset: number;
  headStart: number;
  headYOffset: number;
  bodyProtect: number;
  tailRigid: boolean;
  wingRigid: boolean;
  forwardAxis: ForwardAxis;
  flipUp: boolean;
  pitchDeg: number;
  yawDeg: number;
  rollDeg: number;
  serpentSegments: number;
}

export const DEFAULT_RIG_CONFIG: RigConfig = {
  wingStart: 0.14,
  elbowPos: 0.42,
  tipPos: 0.72,
  blendWidth: 0.08,
  wingYOffset: 0.08,
  wingZOffset: 0.04,
  wingDihedralDeg: 0,
  wingSweepDeg: 0,
  tailStart: -0.18,
  tailYOffset: -0.02,
  headStart: 0.18,
  headYOffset: 0.08,
  bodyProtect: 0.65,
  tailRigid: true,
  wingRigid: true,
  forwardAxis: '+z',
  flipUp: false,
  pitchDeg: 0,
  yawDeg: 0,
  rollDeg: 0,
  serpentSegments: DEFAULT_SERPENT_SEGMENTS,
};

export interface AnimationParams {
  speed: number;
  amplitude: number;
  spread: number;
}

export interface AnimationPresetMeta {
  id: AnimationPresetId;
  species: SpeciesId;
  label: string;
  clipName: string;
  duration: number;
  description: string;
  category: 'ar' | 'chao';
  loopOnce?: boolean;
}

export const ANIMATION_PRESETS: AnimationPresetMeta[] = [
  // --- AVE ---
  { id: 'voo', species: 'ave', label: 'Voo', clipName: 'Arara_Voo', duration: 1.05, description: 'Batida completa com flexão de cotovelo e ponta', category: 'ar' },
  { id: 'planar', species: 'ave', label: 'Planar', clipName: 'Arara_Planar', duration: 2.8, description: 'Planeio suave em térmicas com balanço sutil', category: 'ar' },
  { id: 'pairar', species: 'ave', label: 'Pairar', clipName: 'Arara_Pairar', duration: 0.68, description: 'Batida rápida no lugar para frenagem ou foco', category: 'ar' },
  { id: 'mergulho', species: 'ave', label: 'Mergulho', clipName: 'Arara_Mergulho', duration: 1.4, description: 'Asas recuadas e tremor leve de alta velocidade', category: 'ar' },
  { id: 'repouso', species: 'ave', label: 'Repouso', clipName: 'Arara_Repouso', duration: 3.2, description: 'Respiração calma e olhar curioso', category: 'ar' },
  { id: 'pousar', species: 'ave', label: 'Pousar', clipName: 'Arara_Pousar', duration: 1.9, description: 'Desce do voo, freia com as asas, toca o chão e recolhe', category: 'chao', loopOnce: true },
  { id: 'chao', species: 'ave', label: 'No chão', clipName: 'Arara_Chao', duration: 3.4, description: 'De pé no solo com asas dobradas e olhar atento', category: 'chao' },
  { id: 'comer', species: 'ave', label: 'Comer', clipName: 'Arara_Comer', duration: 2.6, description: 'Bicando frutas ou ração no chão com asas recolhidas', category: 'chao' },
  { id: 'beber', species: 'ave', label: 'Beber', clipName: 'Arara_Beber', duration: 3.2, description: 'Abaixa o bico para beber água e ergue a cabeça para engolir', category: 'chao' },
  { id: 'decolar', species: 'ave', label: 'Decolar', clipName: 'Arara_Decolar', duration: 1.6, description: 'Impulso do chão abrindo as asas de volta ao voo', category: 'chao', loopOnce: true },
  // --- ANFÍBIO ---
  { id: 'anf_parado', species: 'anfibio', label: 'Parado', clipName: 'Anfibio_Parado', duration: 2.8, description: 'Respiração calma com leve movimento de cabeça e tronco', category: 'chao' },
  { id: 'anf_pular', species: 'anfibio', label: 'Pular', clipName: 'Anfibio_Pular', duration: 1.15, description: 'Agacha, impulsiona com as patas traseiras e aterrissa', category: 'chao' },
  { id: 'anf_andar', species: 'anfibio', label: 'Andar', clipName: 'Anfibio_Andar', duration: 1.4, description: 'Caminhada diagonal de quatro patas no solo', category: 'chao' },
  { id: 'anf_nadar', species: 'anfibio', label: 'Nadar', clipName: 'Anfibio_Nadar', duration: 1.25, description: 'Nado com impulso das patas traseiras e corpo alinhado', category: 'ar' },
  { id: 'anf_comer', species: 'anfibio', label: 'Comer', clipName: 'Anfibio_Comer', duration: 1.8, description: 'Avanço rápido com a cabeça para capturar alimento', category: 'chao' },
  // --- MAMÍFERO ---
  { id: 'mam_parado', species: 'mamifero', label: 'Parado', clipName: 'Mamifero_Parado', duration: 3.0, description: 'Respiração calma, olhar atento e leve balanço da cauda', category: 'chao' },
  { id: 'mam_andar', species: 'mamifero', label: 'Andar', clipName: 'Mamifero_Andar', duration: 1.35, description: 'Passo quadrúpede natural em quatro tempos', category: 'chao' },
  { id: 'mam_correr', species: 'mamifero', label: 'Correr', clipName: 'Mamifero_Correr', duration: 0.78, description: 'Galope rápido com flexão do tronco e extensão das patas', category: 'chao' },
  { id: 'mam_comer', species: 'mamifero', label: 'Comer', clipName: 'Mamifero_Comer', duration: 2.8, description: 'Abaixa pescoço e cabeça para pastar ou comer no solo', category: 'chao' },
  { id: 'mam_beber', species: 'mamifero', label: 'Beber', clipName: 'Mamifero_Beber', duration: 3.0, description: 'Inclina-se com calma para beber água e ergue a cabeça', category: 'chao' },
  { id: 'mam_deitar', species: 'mamifero', label: 'Deitar', clipName: 'Mamifero_Deitar', duration: 3.4, description: 'Repouso abaixado no solo com respiração lenta', category: 'chao' },
  // --- RÉPTIL ---
  { id: 'rep_parado', species: 'reptil', label: 'Parado', clipName: 'Reptil_Parado', duration: 3.2, description: 'Repouso esticado com respiração baixa e leve movimento caudal', category: 'chao' },
  { id: 'rep_enrolada', species: 'reptil', label: 'Enrolada', clipName: 'Reptil_Enrolada', duration: 3.8, description: 'Repouso enrolado em espiral natural com leve respiração e olhar', category: 'chao' },
  { id: 'rep_alerta', species: 'reptil', label: 'Alerta', clipName: 'Reptil_Alerta', duration: 3.0, description: 'Ergue a cabeça e o terço frontal do corpo vigiando os lados', category: 'chao' },
  { id: 'rep_rastejar', species: 'reptil', label: 'Rastejar', clipName: 'Reptil_Rastejar', duration: 1.55, description: 'Ondulação lateral ampla em S para deslocamento realista', category: 'chao' },
  { id: 'rep_beber', species: 'reptil', label: 'Beber', clipName: 'Reptil_Beber', duration: 3.2, description: 'Abaixa a cabeça devagar até a água, bebe e ergue para engolir', category: 'chao' },
  { id: 'rep_bote', species: 'reptil', label: 'Bote', clipName: 'Reptil_Bote', duration: 1.15, description: 'Recua o corpo e lança a cabeça com força para frente', category: 'chao' },
  { id: 'rep_nadar', species: 'reptil', label: 'Nadar', clipName: 'Reptil_Nadar', duration: 1.5, description: 'Ondulação lateral fluida na água', category: 'ar' },
  { id: 'rep_comer', species: 'reptil', label: 'Comer', clipName: 'Reptil_Comer', duration: 2.5, description: 'Movimento firme de cabeça para abocanhar alimento', category: 'chao' },
  // --- PEIXE / AQUÁTICO ---
  { id: 'pei_nadar', species: 'peixe', label: 'Nadar', clipName: 'Peixe_Nadar', duration: 1.5, description: 'Nado contínuo (ondulação lateral no pirarucu ou vertical no boto)', category: 'ar' },
  { id: 'pei_rapido', species: 'peixe', label: 'Rápido', clipName: 'Peixe_Rapido', duration: 0.72, description: 'Arrancada forte de nado para fuga ou caça', category: 'ar' },
  { id: 'pei_virar', species: 'peixe', label: 'Virar', clipName: 'Peixe_Virar', duration: 2.0, description: 'Curva suave de corpo inclinando nadadeiras', category: 'ar' },
  { id: 'pei_parado', species: 'peixe', label: 'Parado', clipName: 'Peixe_Parado', duration: 2.8, description: 'Flutuação calma com movimento sutil de cauda e nadadeiras', category: 'ar' },
];

export function getDefaultPresetForSpecies(species: SpeciesId): AnimationPresetId {
  if (species === 'anfibio') return 'anf_parado';
  if (species === 'mamifero') return 'mam_andar';
  if (species === 'reptil') return 'rep_rastejar';
  if (species === 'peixe') return 'pei_nadar';
  return 'voo';
}

export interface ModelStats {
  name: string;
  source: 'demo' | 'upload';
  species: SpeciesId;
  animalId?: ZooAnimalId;
  rigType: RigArchetype;
  meshes: number;
  vertices: number;
  triangles: number;
  hasNativeSkeleton: boolean;
  nativeClips: string[];
  autoRigged: boolean;
  bonesCount: number;
  fileSizeBytes?: number;
}

export interface PlaybackState {
  playing: boolean;
  currentTime: number;
  duration: number;
}

export interface SavedRigProject {
  version: 1;
  species: SpeciesId;
  animalId?: ZooAnimalId;
  modelName: string;
  rigConfig: RigConfig;
  customJoints: CustomJointPositions | null;
  params: AnimationParams;
}

export type DetectedPose = 'reto' | 'inclinado' | 'enrolado';

export interface NormalizedPoint2D {
  x: number;
  y: number;
}

export interface AiDetectionResult {
  detectedName: string;
  species: SpeciesId;
  animalId: ZooAnimalId;
  rigType: RigArchetype;
  pose: DetectedPose;
  confidence: number;
  notes: string;
  recommendedSerpentSegments?: number;
  topPoints?: {
    head?: NormalizedPoint2D;
    neck?: NormalizedPoint2D;
    spine?: NormalizedPoint2D;
    tail?: NormalizedPoint2D;
    wingL?: NormalizedPoint2D;
    wingR?: NormalizedPoint2D;
    armL?: NormalizedPoint2D;
    armR?: NormalizedPoint2D;
    legL?: NormalizedPoint2D;
    legR?: NormalizedPoint2D;
    finL?: NormalizedPoint2D;
    finR?: NormalizedPoint2D;
  };
  sidePoints?: {
    head?: NormalizedPoint2D;
    neck?: NormalizedPoint2D;
    spine?: NormalizedPoint2D;
    tail?: NormalizedPoint2D;
    frontFoot?: NormalizedPoint2D;
    backFoot?: NormalizedPoint2D;
    dorsalFin?: NormalizedPoint2D;
  };
  serpentPathTop?: NormalizedPoint2D[];
}

export interface ImportedClipSummary {
  id: string;
  label: string;
  sourceName: string;
  duration: number;
  mappedBones: number;
}
