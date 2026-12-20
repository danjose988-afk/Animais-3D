import {
  AlignCenterHorizontal,
  Bone,
  Camera,
  ChevronDown,
  ChevronUp,
  Code2,
  Crosshair,
  Download,
  FileUp,
  FlipHorizontal2,
  FolderOpen,
  Loader2,
  Minus,
  MousePointerClick,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useState } from 'react';
import {
  ANIMATION_PRESETS,
  AnimationParams,
  AnimationPresetId,
  CameraPresetId,
  clampSerpentSegments,
  DockTabId,
  ForwardAxis,
  getJointLabel,
  getJointOrderForRig,
  getZooAnimal,
  ImportedClipSummary,
  isLeftLimbJoint,
  isRightLimbJoint,
  JointName,
  MAX_SERPENT_SEGMENTS,
  MIN_SERPENT_SEGMENTS,
  ModelStats,
  PlaybackState,
  RigConfig,
  RigSubTabId,
  SPECIES_LABELS,
  SpeciesId,
  StudioThemeId,
  ZOO_ANIMALS,
  ZooAnimalId,
} from '../types';

interface ControlDockProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  activeTab: DockTabId;
  onTabChange: (tab: DockTabId) => void;
  species: SpeciesId;
  onSpeciesChange: (species: SpeciesId) => void;
  animalId: ZooAnimalId;
  onAnimalChange: (id: ZooAnimalId) => void;
  preset: AnimationPresetId;
  onPresetChange: (preset: AnimationPresetId) => void;
  params: AnimationParams;
  onParamsChange: (params: AnimationParams) => void;
  playback: PlaybackState;
  onTogglePlay: () => void;
  onScrub: (time: number) => void;
  rigConfig: RigConfig;
  onRigConfigChange: (config: RigConfig) => void;
  onResetRig: () => void;
  showSkeleton: boolean;
  onToggleSkeleton: () => void;
  restPoseMode: boolean;
  onToggleRestPose: () => void;
  editJointsMode: boolean;
  onToggleEditJoints: () => void;
  selectedJoint: JointName | null;
  onSelectJoint: (joint: JointName) => void;
  symmetry: boolean;
  onToggleSymmetry: () => void;
  hasCustomJoints: boolean;
  onCenterMidline: () => void;
  onResetCustomJoints: () => void;
  onApplyAndAnimate: () => void;
  cameraPreset: CameraPresetId;
  onCameraPresetChange: (cam: CameraPresetId) => void;
  theme: StudioThemeId;
  onThemeChange: (theme: StudioThemeId) => void;
  stats: ModelStats | null;
  onUploadClick: () => void;
  onSaveProject: () => void;
  onLoadProjectClick: () => void;
  onRestoreDemo: () => void;
  onExportGlb: (exportAll: boolean) => void;
  onOpenSnippet: () => void;
  exporting: boolean;
  detectingAi: boolean;
  onDetectWithAi: () => void;
  onSerpentSegmentsChange: (count: number) => void;
  importedClips: ImportedClipSummary[];
  activeImportedClipId: string | null;
  importingAnim: boolean;
  onImportAnimClick: () => void;
  onSelectImportedClip: (id: string) => void;
  onClearImportedClips: () => void;
}

const CAMERA_OPTIONS: { id: CameraPresetId; label: string }[] = [
  { id: 'tres_quartos', label: '3/4' },
  { id: 'frente', label: 'Frente' },
  { id: 'topo', label: 'Topo' },
  { id: 'lateral', label: 'Lateral' },
];

const THEME_OPTIONS: { id: StudioThemeId; label: string }[] = [
  { id: 'claro', label: 'Estúdio claro' },
  { id: 'escuro', label: 'Estúdio escuro' },
  { id: 'ceu', label: 'Céu aberto' },
];

const AXIS_OPTIONS: { id: ForwardAxis; label: string }[] = [
  { id: '+z', label: '+Z' },
  { id: '-z', label: '-Z' },
  { id: '+x', label: '+X' },
  { id: '-x', label: '-X' },
];

function formatTime(s: number): string {
  return `${s.toFixed(2)}s`;
}

function jointAccentColor(name: JointName): string {
  if (name.startsWith('Wing') || name.startsWith('Arm') || name === 'FinL' || name === 'FinR') {
    return '#0284c7';
  }
  if (name.startsWith('Leg')) return '#7c3aed';
  if (name.startsWith('Tail') || name === 'DorsalFin') return '#059669';
  if (name === 'Neck' || name === 'Head') return '#d97706';
  return '#c81e1e';
}

const SPECIES_ORDER: SpeciesId[] = ['ave', 'anfibio', 'mamifero', 'reptil', 'peixe'];

export function ControlDock({
  collapsed,
  onToggleCollapsed,
  activeTab,
  onTabChange,
  species,
  onSpeciesChange,
  animalId,
  onAnimalChange,
  preset,
  onPresetChange,
  params,
  onParamsChange,
  playback,
  onTogglePlay,
  onScrub,
  rigConfig,
  onRigConfigChange,
  onResetRig,
  showSkeleton,
  onToggleSkeleton,
  restPoseMode,
  onToggleRestPose,
  editJointsMode,
  onToggleEditJoints,
  selectedJoint,
  onSelectJoint,
  symmetry,
  onToggleSymmetry,
  hasCustomJoints,
  onCenterMidline,
  onResetCustomJoints,
  onApplyAndAnimate,
  cameraPreset,
  onCameraPresetChange,
  theme,
  onThemeChange,
  stats,
  onUploadClick,
  onSaveProject,
  onLoadProjectClick,
  onRestoreDemo,
  onExportGlb,
  onOpenSnippet,
  exporting,
  detectingAi,
  onDetectWithAi,
  onSerpentSegmentsChange,
  importedClips,
  activeImportedClipId,
  importingAnim,
  onImportAnimClick,
  onSelectImportedClip,
  onClearImportedClips,
}: ControlDockProps) {
  const [rigSubTab, setRigSubTab] = useState<RigSubTabId>('pontos');
  const isDark = theme === 'escuro';
  const isUpload = stats?.source === 'upload';
  const isPausedForEdit = restPoseMode || editJointsMode;
  const activeAnimal = getZooAnimal(animalId);
  const activePresets = ANIMATION_PRESETS.filter((p) => p.species === species);
  const serpentCount = clampSerpentSegments(rigConfig.serpentSegments);
  const jointOrder = getJointOrderForRig(activeAnimal.rigType, serpentCount);
  const groupAnimals = ZOO_ANIMALS.filter((a) => a.species === species);
  const brasilAnimals = groupAnimals.filter((a) => a.origin === 'brasil');
  const outrosAnimals = groupAnimals.filter((a) => a.origin === 'outros');

  const surfaceCls = isDark
    ? 'bg-[#1b1f27]/95 text-zinc-100 border-white/10 shadow-[0_14px_40px_rgba(0,0,0,0.45)]'
    : 'bg-white/95 text-zinc-900 border-zinc-900/10 shadow-[0_12px_36px_rgba(15,23,42,0.12)]';

  const subtleBtnCls = isDark
    ? 'text-zinc-300 hover:bg-white/10 hover:text-white'
    : 'text-zinc-600 hover:bg-zinc-900/6 hover:text-zinc-900';

  const segWrapCls = isDark ? 'bg-white/6' : 'bg-zinc-900/[0.05]';

  const segActiveCls = isDark
    ? 'bg-zinc-100 text-zinc-900 shadow-sm'
    : 'bg-zinc-900 text-white shadow-sm';

  const dividerCls = isDark ? 'border-white/10' : 'border-zinc-900/10';
  const mutedCls = isDark ? 'text-zinc-400' : 'text-zinc-500';

  const tabItems: { id: DockTabId; label: string; icon: typeof SlidersHorizontal }[] = [
    { id: 'animar', label: 'Animar', icon: Play },
    { id: 'rig', label: 'Esqueleto', icon: Bone },
    { id: 'camera', label: 'Cena', icon: Camera },
    { id: 'exportar', label: 'GLB', icon: Download },
  ];

  const rigSubTabs: { id: RigSubTabId; label: string }[] = [
    { id: 'pontos', label: 'Pontos (mouse)' },
    { id: 'alinhar', label: 'Alinhar' },
    ...(species === 'ave'
      ? ([
          { id: 'asas', label: 'Asas' },
          { id: 'corpo', label: 'Corpo e cauda' },
        ] as { id: RigSubTabId; label: string }[])
      : []),
  ];

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-4 z-20 flex flex-col items-center px-3 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        collapsed ? 'translate-y-[calc(100%-36px)]' : 'translate-y-0'
      } ${isDark ? 'studio-dark' : ''}`}
    >
      <button
        type="button"
        onClick={onToggleCollapsed}
        className={`pointer-events-auto mb-1.5 flex items-center gap-1.5 rounded-t-lg rounded-b-sm border px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#c81e1e] ${surfaceCls}`}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Mostrar controles (tecla H)' : 'Ocultar controles (tecla H)'}
      >
        {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        <span>{collapsed ? 'Controles' : 'Ocultar'}</span>
      </button>

      <div className={`pointer-events-auto w-full max-w-[960px] rounded-xl border ${surfaceCls}`}>
        {/* Top row inside dock */}
        <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 ${dividerCls}`}>
          <div className={`flex items-center gap-0.5 rounded-lg p-0.5 ${segWrapCls}`} role="tablist">
            {tabItems.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onTabChange(id)}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#c81e1e] ${
                    active ? segActiveCls : subtleBtnCls
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex min-w-[180px] flex-1 items-center gap-2 px-1">
            <button
              type="button"
              onClick={onTogglePlay}
              disabled={isPausedForEdit}
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#c81e1e] ${
                isDark
                  ? 'border-white/15 bg-white/8 text-white hover:bg-white/15'
                  : 'border-zinc-900/12 bg-zinc-900/[0.04] text-zinc-900 hover:bg-zinc-900/[0.09]'
              }`}
              aria-label={playback.playing ? 'Pausar animação' : 'Reproduzir animação'}
            >
              {playback.playing && !isPausedForEdit ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5 translate-x-[0.5px]" />
              )}
            </button>
            <input
              type="range"
              className="studio-slider flex-1"
              min={0}
              max={Math.max(0.01, playback.duration)}
              step={0.01}
              disabled={isPausedForEdit}
              value={Math.min(playback.currentTime, playback.duration)}
              onChange={(e) => onScrub(parseFloat(e.target.value))}
              aria-label="Linha do tempo da animação"
            />
            <span className={`font-mono text-[11px] tabular-nums shrink-0 ${mutedCls}`}>
              {editJointsMode
                ? 'Editando'
                : restPoseMode
                  ? 'Repouso'
                  : `${formatTime(playback.currentTime)} / ${formatTime(playback.duration)}`}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onUploadClick}
              className="flex items-center gap-1.5 rounded-lg bg-[#c81e1e] px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#ad1818] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c81e1e]"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Enviar GLB</span>
            </button>
          </div>
        </div>

        {/* Zoo category & animal selector strip */}
        {(activeTab === 'animar' || activeTab === 'rig') && (
          <div
            className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b px-3.5 py-1.5 ${dividerCls}`}
          >
            <div
              className={`flex items-center gap-0.5 overflow-x-auto rounded-md p-0.5 ${segWrapCls}`}
              role="group"
              aria-label="Grupo de animal"
            >
              {SPECIES_ORDER.map((spId) => {
                const active = species === spId;
                return (
                  <button
                    key={spId}
                    type="button"
                    onClick={() => {
                      if (spId !== 'ave' && (rigSubTab === 'asas' || rigSubTab === 'corpo')) {
                        setRigSubTab('pontos');
                      }
                      onSpeciesChange(spId);
                    }}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#c81e1e] ${
                      active ? 'bg-[#c81e1e] text-white shadow-sm' : subtleBtnCls
                    }`}
                  >
                    {SPECIES_LABELS[spId]}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1 overflow-x-auto">
              {outrosAnimals.length > 0 && (
                <span className={`mr-0.5 text-[10px] font-medium ${mutedCls}`}>Brasil:</span>
              )}
              {brasilAnimals.map((animal) => {
                const active = animalId === animal.id;
                return (
                  <button
                    key={animal.id}
                    type="button"
                    onClick={() => {
                      if (animal.rigType !== 'ave' && (rigSubTab === 'asas' || rigSubTab === 'corpo')) {
                        setRigSubTab('pontos');
                      }
                      onAnimalChange(animal.id);
                    }}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? `border-transparent ${segActiveCls}`
                        : `${dividerCls} ${subtleBtnCls}`
                    }`}
                  >
                    {animal.label}
                  </button>
                );
              })}

              {outrosAnimals.length > 0 && (
                <>
                  <span className={`mx-1 text-[10px] font-medium ${mutedCls}`}>| Outros:</span>
                  {outrosAnimals.map((animal) => {
                    const active = animalId === animal.id;
                    return (
                      <button
                        key={animal.id}
                        type="button"
                        onClick={() => onAnimalChange(animal.id)}
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? `border-transparent ${segActiveCls}`
                            : `${dividerCls} ${subtleBtnCls}`
                        }`}
                      >
                        {animal.label}
                      </button>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        )}

        {/* Active tab content */}
        <div className="px-3.5 py-2.5">
          {activeTab === 'animar' && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
                {species === 'ave' ? (
                  <div className="flex flex-col gap-1.5 overflow-x-auto">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-12 shrink-0 text-[10px] font-medium ${mutedCls}`}>No ar</span>
                      <div className={`flex items-center gap-0.5 rounded-lg p-0.5 ${segWrapCls}`}>
                        {activePresets
                          .filter((p) => p.category === 'ar')
                          .map((p) => {
                            const active = !activeImportedClipId && preset === p.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => onPresetChange(p.id)}
                                title={p.description}
                                className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#c81e1e] ${
                                  active ? segActiveCls : subtleBtnCls
                                }`}
                              >
                                {p.label}
                              </button>
                            );
                          })}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className={`w-12 shrink-0 text-[10px] font-medium ${mutedCls}`}>No chão</span>
                      <div className={`flex items-center gap-0.5 rounded-lg p-0.5 ${segWrapCls}`}>
                        {activePresets
                          .filter((p) => p.category === 'chao')
                          .map((p) => {
                            const active = !activeImportedClipId && preset === p.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => onPresetChange(p.id)}
                                title={p.description}
                                className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#c81e1e] ${
                                  active ? segActiveCls : subtleBtnCls
                                }`}
                              >
                                {p.label}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    <span className={`w-12 shrink-0 text-[10px] font-medium ${mutedCls}`}>Ações</span>
                    <div className={`flex items-center gap-0.5 rounded-lg p-0.5 ${segWrapCls}`}>
                      {activePresets.map((p) => {
                        const active = !activeImportedClipId && preset === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => onPresetChange(p.id)}
                            title={p.description}
                            className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#c81e1e] ${
                              active ? segActiveCls : subtleBtnCls
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div
                  className={`grid flex-1 gap-3 md:max-w-[390px] ${
                    species === 'ave' ? 'grid-cols-3' : 'grid-cols-2 md:max-w-[270px]'
                  }`}
                >
                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedCls}>Velocidade</span>
                      <span className="font-mono tabular-nums">{params.speed.toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider w-full"
                      min={0.2}
                      max={2.4}
                      step={0.05}
                      value={params.speed}
                      onChange={(e) =>
                        onParamsChange({ ...params, speed: parseFloat(e.target.value) })
                      }
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedCls}>{species === 'ave' ? 'Batida' : 'Amplitude'}</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(params.amplitude * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider w-full"
                      min={0.25}
                      max={1.6}
                      step={0.05}
                      disabled={Boolean(activeImportedClipId)}
                      value={params.amplitude}
                      onChange={(e) =>
                        onParamsChange({ ...params, amplitude: parseFloat(e.target.value) })
                      }
                    />
                  </label>

                  {species === 'ave' && (
                    <label className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className={mutedCls}>Abertura</span>
                        <span className="font-mono tabular-nums">
                          {params.spread >= 0
                            ? `+${Math.round(params.spread * 100)}%`
                            : `${Math.round(params.spread * 100)}%`}
                        </span>
                      </div>
                      <input
                        type="range"
                        className="studio-slider w-full"
                        min={-1}
                        max={1}
                        step={0.05}
                        disabled={Boolean(activeImportedClipId)}
                        value={params.spread}
                        onChange={(e) =>
                          onParamsChange({ ...params, spread: parseFloat(e.target.value) })
                        }
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Reference GLB animation importer row */}
              <div className={`flex flex-wrap items-center gap-1.5 border-t pt-2 ${dividerCls}`}>
                <button
                  type="button"
                  onClick={onImportAnimClick}
                  disabled={importingAnim}
                  className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 ${
                    isDark
                      ? 'border-sky-400/35 bg-sky-400/12 text-sky-300 hover:bg-sky-400/20'
                      : 'border-sky-700/25 bg-sky-600/10 text-sky-800 hover:bg-sky-600/18'
                  }`}
                  title="Importe um arquivo .glb/.gltf animado de referência para transferir os movimentos para este animal"
                >
                  {importingAnim ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileUp className="h-3.5 w-3.5" />
                  )}
                  <span>{importingAnim ? 'Transferindo...' : 'Importar animação (GLB)'}</span>
                </button>

                {importedClips.length > 0 && (
                  <>
                    <span className={`ml-1 text-[10px] font-medium ${mutedCls}`}>Importadas:</span>
                    <div className={`flex items-center gap-0.5 overflow-x-auto rounded-lg p-0.5 ${segWrapCls}`}>
                      {importedClips.map((clip) => {
                        const active = activeImportedClipId === clip.id;
                        return (
                          <button
                            key={clip.id}
                            type="button"
                            onClick={() => onSelectImportedClip(clip.id)}
                            title={`${clip.sourceName} · ${clip.mappedBones} pontos transferidos (${clip.duration.toFixed(1)}s)`}
                            className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                              active ? segActiveCls : subtleBtnCls
                            }`}
                          >
                            {clip.label}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={onClearImportedClips}
                      className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${subtleBtnCls}`}
                      title="Remover animações importadas"
                    >
                      <X className="h-3 w-3" />
                      <span>Limpar</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {activeTab === 'rig' && (
            <div className="flex flex-col gap-2.5">
              {/* Sub-tab bar + global rig toggles */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className={`flex items-center gap-0.5 overflow-x-auto rounded-md p-0.5 ${segWrapCls}`}>
                    {rigSubTabs.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setRigSubTab(sub.id)}
                        className={`rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                          rigSubTab === sub.id ? segActiveCls : subtleBtnCls
                        }`}
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={onToggleSkeleton}
                    className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                      showSkeleton
                        ? 'border-[#c81e1e] bg-[#c81e1e]/12 text-[#c81e1e]'
                        : `${dividerCls} ${subtleBtnCls}`
                    }`}
                  >
                    <Bone className="h-3 w-3" />
                    <span>Esqueleto</span>
                  </button>

                  {isUpload && (
                    <button
                      type="button"
                      onClick={onToggleRestPose}
                      disabled={editJointsMode}
                      className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors disabled:opacity-45 ${
                        restPoseMode && !editJointsMode
                          ? 'border-[#c81e1e] bg-[#c81e1e]/12 text-[#c81e1e]'
                          : `${dividerCls} ${subtleBtnCls}`
                      }`}
                    >
                      <Crosshair className="h-3 w-3" />
                      <span>Repouso</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {isUpload && (
                    <button
                      type="button"
                      onClick={onResetRig}
                      className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${subtleBtnCls}`}
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Zerar ajustes</span>
                    </button>
                  )}
                </div>
              </div>

              {!isUpload && (
                <p className={`text-xs ${mutedCls}`}>
                  Envie seu arquivo GLB de <span className="font-medium">{activeAnimal.label}</span> para clicar e arrastar cada um dos {stats?.bonesCount ?? 0} pontos com o mouse.
                </p>
              )}

              {/* Sub-tab 0: Direct Mouse 3D Joint Editing */}
              {isUpload && rigSubTab === 'pontos' && (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={onToggleEditJoints}
                        className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                          editJointsMode
                            ? 'border-[#c81e1e] bg-[#c81e1e] text-white'
                            : `${dividerCls} ${subtleBtnCls}`
                        }`}
                      >
                        <MousePointerClick className="h-3.5 w-3.5" />
                        <span>{editJointsMode ? 'Arrastando pontos (ativo)' : 'Editar com mouse'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={onToggleSymmetry}
                        className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                          symmetry
                            ? 'border-[#0284c7] bg-[#0284c7]/14 text-[#0284c7]'
                            : `${dividerCls} ${subtleBtnCls}`
                        }`}
                        title={
                          symmetry
                            ? 'Ligado: mover um lado espelha o outro automaticamente'
                            : 'Desligado: cada lado se move de forma independente'
                        }
                      >
                        <FlipHorizontal2 className="h-3 w-3" />
                        <span>{symmetry ? 'Espelhar lados: Ligado' : 'Espelhar lados: Desligado'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={onCenterMidline}
                        className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${dividerCls} ${subtleBtnCls}`}
                        title="Alinha os pontos centrais exatamente em X = 0"
                      >
                        <AlignCenterHorizontal className="h-3 w-3" />
                        <span>Centralizar X</span>
                      </button>

                      <button
                        type="button"
                        onClick={onDetectWithAi}
                        disabled={detectingAi}
                        className={`flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors disabled:opacity-60 ${
                          isDark
                            ? 'border-amber-400/40 bg-amber-400/15 text-amber-300 hover:bg-amber-400/25'
                            : 'border-amber-600/35 bg-amber-500/12 text-amber-800 hover:bg-amber-500/20'
                        }`}
                        title="A IA analisa 3 vistas do modelo 3D para identificar o animal e pré-alinhar os pontos"
                      >
                        {detectingAi ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Sparkles className="h-3 w-3" />
                        )}
                        <span>{detectingAi ? 'Analisando...' : 'Detectar com IA'}</span>
                      </button>

                      {activeAnimal.rigType === 'serpente' && (
                        <div
                          className={`flex items-center gap-0.5 rounded-md border px-1 py-0.5 ${dividerCls}`}
                          title="Adicione ou remova pontos da coluna sem perder a curva da cobra"
                        >
                          <button
                            type="button"
                            onClick={() => onSerpentSegmentsChange(serpentCount - 2)}
                            disabled={serpentCount <= MIN_SERPENT_SEGMENTS}
                            className={`flex h-5 w-5 items-center justify-center rounded transition-colors disabled:opacity-35 ${subtleBtnCls}`}
                            aria-label="Remover pontos"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="px-1.5 font-mono text-[11px] tabular-nums whitespace-nowrap">
                            {serpentCount} pts
                          </span>
                          <button
                            type="button"
                            onClick={() => onSerpentSegmentsChange(serpentCount + 2)}
                            disabled={serpentCount >= MAX_SERPENT_SEGMENTS}
                            className={`flex h-5 w-5 items-center justify-center rounded transition-colors disabled:opacity-35 ${subtleBtnCls}`}
                            aria-label="Adicionar pontos"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      )}

                      {hasCustomJoints && (
                        <button
                          type="button"
                          onClick={onResetCustomJoints}
                          className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${subtleBtnCls}`}
                        >
                          Resetar pontos
                        </button>
                      )}
                    </div>

                    {editJointsMode && (
                      <button
                        type="button"
                        onClick={onApplyAndAnimate}
                        className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${segActiveCls}`}
                      >
                        <Play className="h-3 w-3" />
                        <span>{species === 'ave' ? 'Testar voo' : 'Testar animação'}</span>
                      </button>
                    )}
                  </div>

                  {/* Quick joint selector row — when Espelhar lados is off, EVERY left and right sphere is listed independently! */}
                  <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                    {jointOrder
                      .filter((j) => !(symmetry && isRightLimbJoint(j)))
                      .map((joint) => {
                        const active = editJointsMode && selectedJoint === joint;
                        const baseLabel = getJointLabel(joint);
                        const label =
                          symmetry && isLeftLimbJoint(joint)
                            ? baseLabel.replace(' Esq.', ' (E/D)')
                            : baseLabel;
                        return (
                          <button
                            key={joint}
                            type="button"
                            onClick={() => onSelectJoint(joint)}
                            className={`rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                              active
                                ? 'border-transparent text-white shadow-sm'
                                : `${dividerCls} ${subtleBtnCls}`
                            }`}
                            style={
                              active ? { backgroundColor: jointAccentColor(joint) } : undefined
                            }
                          >
                            {label}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Sub-tab 1: Coarse & Fine Alignment */}
              {isUpload && rigSubTab === 'alinhar' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
                  <div className="flex flex-wrap items-center gap-1.5 sm:col-span-4">
                    <span className={`text-[11px] ${mutedCls}`}>Frente:</span>
                    <div className={`flex items-center gap-0.5 rounded-md p-0.5 ${segWrapCls}`}>
                      {AXIS_OPTIONS.map((ax) => (
                        <button
                          key={ax.id}
                          type="button"
                          onClick={() =>
                            onRigConfigChange({ ...rigConfig, forwardAxis: ax.id })
                          }
                          className={`rounded px-2 py-1 text-[11px] font-mono font-medium transition-colors ${
                            rigConfig.forwardAxis === ax.id ? segActiveCls : subtleBtnCls
                          }`}
                        >
                          {ax.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onRigConfigChange({ ...rigConfig, flipUp: !rigConfig.flipUp })
                      }
                      className={`rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                        rigConfig.flipUp
                          ? 'border-[#c81e1e] bg-[#c81e1e]/12 text-[#c81e1e]'
                          : `${dividerCls} ${subtleBtnCls}`
                      }`}
                    >
                      90°
                    </button>
                  </div>

                  <label className="flex flex-col gap-1 sm:col-span-3">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedCls}>Inclinação (X)</span>
                      <span className="font-mono tabular-nums">{Math.round(rigConfig.pitchDeg)}°</span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider w-full"
                      min={-60}
                      max={60}
                      step={1}
                      value={rigConfig.pitchDeg}
                      onChange={(e) =>
                        onRigConfigChange({ ...rigConfig, pitchDeg: parseFloat(e.target.value) })
                      }
                    />
                  </label>

                  <label className="flex flex-col gap-1 sm:col-span-3">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedCls}>Rotação (Y)</span>
                      <span className="font-mono tabular-nums">{Math.round(rigConfig.yawDeg)}°</span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider w-full"
                      min={-180}
                      max={180}
                      step={1}
                      value={rigConfig.yawDeg}
                      onChange={(e) =>
                        onRigConfigChange({ ...rigConfig, yawDeg: parseFloat(e.target.value) })
                      }
                    />
                  </label>

                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedCls}>Nivelar (Z)</span>
                      <span className="font-mono tabular-nums">{Math.round(rigConfig.rollDeg)}°</span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider w-full"
                      min={-45}
                      max={45}
                      step={1}
                      value={rigConfig.rollDeg}
                      onChange={(e) =>
                        onRigConfigChange({ ...rigConfig, rollDeg: parseFloat(e.target.value) })
                      }
                    />
                  </label>
                </div>
              )}

              {/* Sub-tab 2: Wing Joint Placement sliders */}
              {isUpload && rigSubTab === 'asas' && (
                <div className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedCls}>Ombro</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(rigConfig.wingStart * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider w-full"
                      min={0.05}
                      max={0.34}
                      step={0.01}
                      value={rigConfig.wingStart}
                      onChange={(e) =>
                        onRigConfigChange({ ...rigConfig, wingStart: parseFloat(e.target.value) })
                      }
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedCls}>Cotovelo</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(rigConfig.elbowPos * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider w-full"
                      min={0.22}
                      max={0.68}
                      step={0.01}
                      value={rigConfig.elbowPos}
                      onChange={(e) =>
                        onRigConfigChange({ ...rigConfig, elbowPos: parseFloat(e.target.value) })
                      }
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedCls}>Ponta</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(rigConfig.tipPos * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider w-full"
                      min={0.5}
                      max={0.92}
                      step={0.01}
                      value={rigConfig.tipPos}
                      onChange={(e) =>
                        onRigConfigChange({ ...rigConfig, tipPos: parseFloat(e.target.value) })
                      }
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedCls}>Altura da asa</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(rigConfig.wingYOffset * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider w-full"
                      min={-0.35}
                      max={0.45}
                      step={0.01}
                      value={rigConfig.wingYOffset}
                      onChange={(e) =>
                        onRigConfigChange({ ...rigConfig, wingYOffset: parseFloat(e.target.value) })
                      }
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedCls}>Recuo Z</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(rigConfig.wingZOffset * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider w-full"
                      min={-0.3}
                      max={0.35}
                      step={0.01}
                      value={rigConfig.wingZOffset}
                      onChange={(e) =>
                        onRigConfigChange({ ...rigConfig, wingZOffset: parseFloat(e.target.value) })
                      }
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedCls}>Diedro (V)</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(rigConfig.wingDihedralDeg)}°
                      </span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider w-full"
                      min={-35}
                      max={35}
                      step={1}
                      value={rigConfig.wingDihedralDeg}
                      onChange={(e) =>
                        onRigConfigChange({
                          ...rigConfig,
                          wingDihedralDeg: parseFloat(e.target.value),
                        })
                      }
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedCls}>Varredura</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(rigConfig.wingSweepDeg)}°
                      </span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider w-full"
                      min={-35}
                      max={35}
                      step={1}
                      value={rigConfig.wingSweepDeg}
                      onChange={(e) =>
                        onRigConfigChange({
                          ...rigConfig,
                          wingSweepDeg: parseFloat(e.target.value),
                        })
                      }
                    />
                  </label>

                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() =>
                        onRigConfigChange({ ...rigConfig, wingRigid: !rigConfig.wingRigid })
                      }
                      className={`w-full rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                        rigConfig.wingRigid
                          ? 'border-[#0284c7] bg-[#0284c7]/12 text-[#0284c7]'
                          : `${dividerCls} ${subtleBtnCls}`
                      }`}
                    >
                      {rigConfig.wingRigid ? 'Asas rígidas' : 'Asas suaves'}
                    </button>
                  </div>
                </div>
              )}

              {/* Sub-tab 3: Belly Protection, Rigid Tail, Head Placement */}
              {isUpload && rigSubTab === 'corpo' && (
                <div className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedCls}>Proteger barriga</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(rigConfig.bodyProtect * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider w-full"
                      min={0}
                      max={1}
                      step={0.05}
                      value={rigConfig.bodyProtect}
                      onChange={(e) =>
                        onRigConfigChange({ ...rigConfig, bodyProtect: parseFloat(e.target.value) })
                      }
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedCls}>Início da cauda</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(rigConfig.tailStart * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider w-full"
                      min={-0.45}
                      max={-0.02}
                      step={0.01}
                      value={rigConfig.tailStart}
                      onChange={(e) =>
                        onRigConfigChange({ ...rigConfig, tailStart: parseFloat(e.target.value) })
                      }
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedCls}>Altura cauda</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(rigConfig.tailYOffset * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider w-full"
                      min={-0.4}
                      max={0.35}
                      step={0.01}
                      value={rigConfig.tailYOffset}
                      onChange={(e) =>
                        onRigConfigChange({ ...rigConfig, tailYOffset: parseFloat(e.target.value) })
                      }
                    />
                  </label>

                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() =>
                        onRigConfigChange({ ...rigConfig, tailRigid: !rigConfig.tailRigid })
                      }
                      className={`w-full rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                        rigConfig.tailRigid
                          ? 'border-[#059669] bg-[#059669]/12 text-[#059669]'
                          : `${dividerCls} ${subtleBtnCls}`
                      }`}
                    >
                      {rigConfig.tailRigid ? 'Cauda rígida' : 'Cauda suave'}
                    </button>
                  </div>

                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedCls}>Início cabeça</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(rigConfig.headStart * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider w-full"
                      min={0.05}
                      max={0.42}
                      step={0.01}
                      value={rigConfig.headStart}
                      onChange={(e) =>
                        onRigConfigChange({ ...rigConfig, headStart: parseFloat(e.target.value) })
                      }
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedCls}>Altura cabeça</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(rigConfig.headYOffset * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider w-full"
                      min={-0.25}
                      max={0.45}
                      step={0.01}
                      value={rigConfig.headYOffset}
                      onChange={(e) =>
                        onRigConfigChange({ ...rigConfig, headYOffset: parseFloat(e.target.value) })
                      }
                    />
                  </label>

                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedCls}>Suavização das dobras</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(rigConfig.blendWidth * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      className="studio-slider w-full"
                      min={0.03}
                      max={0.22}
                      step={0.01}
                      value={rigConfig.blendWidth}
                      onChange={(e) =>
                        onRigConfigChange({ ...rigConfig, blendWidth: parseFloat(e.target.value) })
                      }
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          {activeTab === 'camera' && (
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <span className={`text-xs ${mutedCls}`}>Câmera</span>
                <div className={`flex items-center gap-0.5 rounded-lg p-0.5 ${segWrapCls}`}>
                  {CAMERA_OPTIONS.map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => onCameraPresetChange(cam.id)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                        cameraPreset === cam.id ? segActiveCls : subtleBtnCls
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className={`text-xs ${mutedCls}`}>Fundo</span>
                <div className={`flex items-center gap-0.5 rounded-lg p-0.5 ${segWrapCls}`}>
                  {THEME_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onThemeChange(opt.id)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                        theme === opt.id ? segActiveCls : subtleBtnCls
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'exportar' && (
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs ${mutedCls}`}>
                {stats && (
                  <>
                    <span className={isDark ? 'text-zinc-200 font-medium' : 'text-zinc-900 font-medium'}>
                      {stats.name}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {stats.triangles.toLocaleString('pt-BR')} triângulos
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{stats.bonesCount} ossos</span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onSaveProject}
                  className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${dividerCls} ${subtleBtnCls}`}
                  title="Salva os ajustes do esqueleto e da animação em um arquivo .json"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Salvar projeto</span>
                </button>

                <button
                  type="button"
                  onClick={onLoadProjectClick}
                  className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${dividerCls} ${subtleBtnCls}`}
                  title="Reabre um arquivo de ajustes .json salvo anteriormente"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>Abrir projeto</span>
                </button>

                {stats?.source === 'upload' && (
                  <button
                    type="button"
                    onClick={onRestoreDemo}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${dividerCls} ${subtleBtnCls}`}
                  >
                    Voltar a {activeAnimal.label}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onOpenSnippet}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${dividerCls} ${subtleBtnCls}`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>Código Three.js</span>
                </button>

                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => onExportGlb(false)}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-50 ${dividerCls} ${subtleBtnCls}`}
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Só {ANIMATION_PRESETS.find((p) => p.id === preset)?.label}</span>
                </button>

                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => onExportGlb(true)}
                  className="flex items-center gap-1.5 rounded-lg bg-[#c81e1e] px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[#ad1818] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>
                    {exporting
                      ? 'Exportando...'
                      : `Exportar ${activePresets.length} animações (.glb)`}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
