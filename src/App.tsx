import { Upload } from 'lucide-react';
import { ChangeEvent, DragEvent, useCallback, useEffect, useRef, useState } from 'react';
import { ControlDock } from './components/ControlDock';
import { SnippetModal } from './components/SnippetModal';
import { StudioController, StudioViewport } from './components/StudioViewport';
import {
  AnimationParams,
  AnimationPresetId,
  CameraPresetId,
  clampSerpentSegments,
  DEFAULT_RIG_CONFIG,
  DockTabId,
  getDefaultAnimalForSpecies,
  getDefaultPresetForSpecies,
  getJointLabel,
  getZooAnimal,
  ImportedClipSummary,
  JointName,
  ModelStats,
  PlaybackState,
  RigConfig,
  SavedRigProject,
  SPECIES_LABELS,
  SpeciesId,
  StudioThemeId,
  ZooAnimalId,
} from './types';

const VALID_SPECIES: SpeciesId[] = ['ave', 'anfibio', 'mamifero', 'reptil', 'peixe'];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function App() {
  const studioRef = useRef<StudioController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const refAnimInputRef = useRef<HTMLInputElement | null>(null);
  const projectInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [collapsed, setCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<DockTabId>('animar');
  const [species, setSpecies] = useState<SpeciesId>('ave');
  const [animalId, setAnimalId] = useState<ZooAnimalId>('arara_azul');
  const [preset, setPreset] = useState<AnimationPresetId>('voo');
  const [params, setParams] = useState<AnimationParams>({
    speed: 1.0,
    amplitude: 1.0,
    spread: 0.0,
  });
  const [playback, setPlayback] = useState<PlaybackState>({
    playing: true,
    currentTime: 0,
    duration: 1.05,
  });
  const [rigConfig, setRigConfig] = useState<RigConfig>({ ...DEFAULT_RIG_CONFIG });
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [restPoseMode, setRestPoseMode] = useState(false);
  const [editJointsMode, setEditJointsMode] = useState(false);
  const [selectedJoint, setSelectedJoint] = useState<JointName | null>(null);
  // Desligado por padrão: cada lado se move de forma independente
  const [symmetry, setSymmetry] = useState(false);
  const [hasCustomJoints, setHasCustomJoints] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('tres_quartos');
  const [theme, setTheme] = useState<StudioThemeId>('claro');
  const [stats, setStats] = useState<ModelStats | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [detectingAi, setDetectingAi] = useState(false);
  const [importedClips, setImportedClips] = useState<ImportedClipSummary[]>([]);
  const [activeImportedClipId, setActiveImportedClipId] = useState<string | null>(null);
  const [importingAnim, setImportingAnim] = useState(false);
  const [snippetOpen, setSnippetOpen] = useState(false);
  const [notice, setNotice] = useState<{ text: string; kind: 'info' | 'error' } | null>(null);

  const showNotice = useCallback((text: string, kind: 'info' | 'error' = 'info') => {
    setNotice({ text, kind });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setNotice(null), 3800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        snippetOpen
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setCollapsed((v) => !v);
      } else if (e.code === 'Space' && !editJointsMode) {
        e.preventDefault();
        setPlayback((prev) => {
          const next = !prev.playing;
          studioRef.current?.setPlaying(next);
          return { ...prev, playing: next };
        });
      } else if (e.key === 'r' || e.key === 'R') {
        setCameraPreset('tres_quartos');
        studioRef.current?.resetView();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [snippetOpen, editJointsMode]);

  const handleLoadFile = useCallback(
    async (file: File) => {
      if (!/\.(glb|gltf)$/i.test(file.name)) {
        showNotice('Envie um arquivo 3D no formato .glb ou .gltf.', 'error');
        return;
      }
      await studioRef.current?.loadGlbFile(file);
      setImportedClips([]);
      setActiveImportedClipId(null);
      setActiveTab('rig');
      setShowSkeleton(true);
      setRestPoseMode(true);
      setEditJointsMode(true);
      studioRef.current?.setEditJointsMode(true);
      showNotice(`"${file.name}" carregado. Arraste os pontos coloridos com o mouse!`);
    },
    [showNotice],
  );

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleLoadFile(file);
    e.target.value = '';
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!dragOver) setDragOver(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDragOver(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleLoadFile(file);
  };

  const handleSpeciesChange = (next: SpeciesId) => {
    if (next === species) return;
    const defAnimal = getDefaultAnimalForSpecies(next);
    setSpecies(next);
    setAnimalId(defAnimal.id);
    setSelectedJoint(null);
    setHasCustomJoints(false);
    setImportedClips([]);
    setActiveImportedClipId(null);
    setPreset(getDefaultPresetForSpecies(next));
    studioRef.current?.setSpecies(next);
    showNotice(`${SPECIES_LABELS[next]}: ${defAnimal.label} selecionado.`);
  };

  const handleAnimalChange = (nextId: ZooAnimalId) => {
    const meta = getZooAnimal(nextId);
    const prevMeta = getZooAnimal(animalId);
    setSpecies(meta.species);
    setAnimalId(meta.id);
    if (meta.rigType !== prevMeta.rigType) {
      setSelectedJoint(null);
      setHasCustomJoints(false);
      setImportedClips([]);
      setActiveImportedClipId(null);
    }
    if (meta.species !== species) {
      setPreset(getDefaultPresetForSpecies(meta.species));
    }
    studioRef.current?.setAnimal(meta.id);
  };

  const handlePresetChange = (next: AnimationPresetId) => {
    setActiveImportedClipId(null);
    setPreset(next);
    studioRef.current?.setPreset(next);
  };

  const handleParamsChange = (next: AnimationParams) => {
    setParams(next);
    studioRef.current?.setParams(next);
  };

  const handleTogglePlay = () => {
    const next = !playback.playing;
    setPlayback((p) => ({ ...p, playing: next }));
    studioRef.current?.setPlaying(next);
  };

  const handleScrub = (time: number) => {
    studioRef.current?.scrubTo(time);
  };

  const handleRigConfigChange = (next: RigConfig) => {
    setRigConfig(next);
    studioRef.current?.applyRigConfig(next);
  };

  const handleResetRig = () => {
    const reset = { ...DEFAULT_RIG_CONFIG };
    setRigConfig(reset);
    studioRef.current?.resetCustomJoints();
    studioRef.current?.applyRigConfig(reset);
  };

  const handleToggleSkeleton = () => {
    const next = !showSkeleton;
    setShowSkeleton(next);
    if (!next && editJointsMode) {
      setEditJointsMode(false);
      studioRef.current?.setEditJointsMode(false);
    }
    studioRef.current?.setShowSkeleton(next);
  };

  const handleToggleRestPose = () => {
    const next = !restPoseMode;
    setRestPoseMode(next);
    studioRef.current?.setRestPoseMode(next);
  };

  const handleToggleEditJoints = () => {
    const next = !editJointsMode;
    setEditJointsMode(next);
    if (next) {
      setShowSkeleton(true);
      setRestPoseMode(true);
    }
    studioRef.current?.setEditJointsMode(next);
  };

  const handleSelectJoint = (joint: JointName) => {
    setEditJointsMode(true);
    setShowSkeleton(true);
    setRestPoseMode(true);
    setSelectedJoint(joint);
    studioRef.current?.setSelectedJoint(joint);
  };

  const handleToggleSymmetry = () => {
    const next = !symmetry;
    setSymmetry(next);
    studioRef.current?.setSymmetry(next);
  };

  const handleCenterMidline = () => {
    studioRef.current?.centerMidlineJoints();
    showNotice('Eixo central alinhado em X = 0.');
  };

  const handleResetCustomJoints = () => {
    studioRef.current?.resetCustomJoints();
    showNotice('Pontos restaurados para o encaixe automático.');
  };

  const handleSerpentSegmentsChange = (nextCount: number) => {
    const clamped = clampSerpentSegments(nextCount);
    setRigConfig((prev) => ({ ...prev, serpentSegments: clamped }));
    studioRef.current?.setSerpentSegments(clamped);
    showNotice(`Esqueleto da cobra ajustado para ${clamped} pontos.`);
  };

  const handleDetectWithAi = async () => {
    if (!studioRef.current || detectingAi) return;
    setDetectingAi(true);
    try {
      const result = await studioRef.current.detectWithAi();
      const targetMeta = getZooAnimal(result.animalId);
      setSpecies(targetMeta.species);
      setAnimalId(targetMeta.id);
      setPreset(getDefaultPresetForSpecies(targetMeta.species));
      setSelectedJoint(null);
      setShowSkeleton(true);
      setRestPoseMode(true);
      setEditJointsMode(true);
      studioRef.current.setEditJointsMode(true);

      if (targetMeta.rigType === 'serpente') {
        const count = clampSerpentSegments(
          result.recommendedSerpentSegments ?? (result.pose === 'enrolado' ? 16 : 10),
        );
        setRigConfig((prev) => ({ ...prev, serpentSegments: count }));
        showNotice(
          `IA: ${result.detectedName} (${result.pose}) · ${count} pontos pré-alinhados.`,
        );
      } else {
        showNotice(
          `IA: ${result.detectedName} (${targetMeta.label}, ${result.pose}) · pontos pré-alinhados.`,
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível identificar o animal com a IA.';
      showNotice(msg, 'error');
    } finally {
      setDetectingAi(false);
    }
  };

  const handleApplyAndAnimate = () => {
    setEditJointsMode(false);
    setRestPoseMode(false);
    studioRef.current?.setEditJointsMode(false);
    studioRef.current?.setRestPoseMode(false);
    studioRef.current?.setPlaying(true);
    setPlayback((p) => ({ ...p, playing: true }));
    setActiveTab('animar');
  };

  const handleTabChange = (tab: DockTabId) => {
    setActiveTab(tab);
    if (tab === 'animar' && (restPoseMode || editJointsMode)) {
      setEditJointsMode(false);
      setRestPoseMode(false);
      studioRef.current?.setEditJointsMode(false);
      studioRef.current?.setRestPoseMode(false);
    }
  };

  const handleCameraPresetChange = (cam: CameraPresetId) => {
    setCameraPreset(cam);
    studioRef.current?.setCameraPreset(cam);
  };

  const handleThemeChange = (next: StudioThemeId) => {
    setTheme(next);
    studioRef.current?.setTheme(next);
  };

  const handleSaveProject = () => {
    if (!studioRef.current) return;
    const data = studioRef.current.getProjectData();
    const safeName =
      (data.modelName || 'animal')
        .replace(/\.(glb|gltf)$/i, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'animal';
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}_projeto.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showNotice(`Projeto salvo: ${a.download}`);
  };

  const handleLoadProjectFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<SavedRigProject>;
      if (
        parsed.version !== 1 ||
        !parsed.species ||
        !VALID_SPECIES.includes(parsed.species) ||
        !parsed.rigConfig ||
        !parsed.params
      ) {
        showNotice('Arquivo de projeto inválido. Escolha um .json salvo neste estúdio.', 'error');
        return;
      }
      const targetAnimal = parsed.animalId
        ? getZooAnimal(parsed.animalId)
        : getDefaultAnimalForSpecies(parsed.species);
      const project: SavedRigProject = {
        version: 1,
        species: targetAnimal.species,
        animalId: targetAnimal.id,
        modelName: parsed.modelName || file.name,
        rigConfig: { ...DEFAULT_RIG_CONFIG, ...parsed.rigConfig },
        customJoints: parsed.customJoints ?? null,
        params: parsed.params,
      };
      setSpecies(project.species);
      setAnimalId(targetAnimal.id);
      setRigConfig(project.rigConfig);
      setParams(project.params);
      setHasCustomJoints(Boolean(project.customJoints));
      setSelectedJoint(null);
      setPreset(getDefaultPresetForSpecies(project.species));
      studioRef.current?.applyProjectData(project);
      showNotice(
        stats?.source === 'upload'
          ? `Ajustes aplicados de "${file.name}".`
          : `Projeto "${file.name}" carregado. Envie o GLB correspondente para ver nos pontos salvos.`,
      );
    } catch {
      showNotice('Não foi possível abrir o arquivo de projeto (.json).', 'error');
    }
  };

  const handleProjectInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleLoadProjectFile(file);
    e.target.value = '';
  };

  const handleRestoreDemo = () => {
    const meta = getZooAnimal(animalId);
    setEditJointsMode(false);
    setRestPoseMode(false);
    setShowSkeleton(false);
    setSelectedJoint(null);
    setHasCustomJoints(false);
    setImportedClips([]);
    setActiveImportedClipId(null);
    studioRef.current?.restoreDemo();
    studioRef.current?.setShowSkeleton(false);
    showNotice(`${meta.label} de demonstração restaurado.`);
  };

  const handleImportRefAnim = async (file: File) => {
    if (!/\.(glb|gltf)$/i.test(file.name)) {
      showNotice('Envie um arquivo de referência no formato .glb ou .gltf.', 'error');
      return;
    }
    if (!studioRef.current || importingAnim) return;
    setImportingAnim(true);
    try {
      const summaries = await studioRef.current.importReferenceGlb(file);
      setImportedClips(summaries);
      setActiveImportedClipId(summaries[0]?.id ?? null);
      setEditJointsMode(false);
      setRestPoseMode(false);
      setActiveTab('animar');
      setPlayback((p) => ({ ...p, playing: true }));
      showNotice(
        `${summaries.length} ${
          summaries.length === 1 ? 'animação transferida' : 'animações transferidas'
        } de "${file.name}".`,
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível importar as animações deste arquivo GLB.';
      showNotice(msg, 'error');
    } finally {
      setImportingAnim(false);
    }
  };

  const handleRefAnimInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleImportRefAnim(file);
    e.target.value = '';
  };

  const handleSelectImportedClip = (id: string) => {
    setActiveImportedClipId(id);
    setEditJointsMode(false);
    setRestPoseMode(false);
    setPlayback((p) => ({ ...p, playing: true }));
    studioRef.current?.selectImportedClip(id);
  };

  const handleClearImportedClips = () => {
    setImportedClips([]);
    setActiveImportedClipId(null);
    studioRef.current?.clearImportedClips();
    showNotice('Animações importadas removidas.');
  };

  const handleExportGlb = async (exportAll: boolean) => {
    if (!studioRef.current || exporting) return;
    setExporting(true);
    try {
      const res = await studioRef.current.exportGlb(exportAll);
      showNotice(
        `Exportado: ${res.fileName} (${formatBytes(res.sizeBytes)} · ${res.clipsCount} ${
          res.clipsCount === 1 ? 'animação' : 'animações'
        }).`,
      );
    } catch (err) {
      console.error('Erro ao exportar GLB:', err);
      showNotice('Falha ao exportar o arquivo .glb. Tente novamente.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const isDark = theme === 'escuro';

  return (
    <div
      className="relative h-screen w-screen overflow-hidden"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
        className="hidden"
        onChange={handleFileInputChange}
      />
      <input
        ref={refAnimInputRef}
        type="file"
        accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
        className="hidden"
        onChange={handleRefAnimInputChange}
      />
      <input
        ref={projectInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleProjectInputChange}
      />

      <StudioViewport
        ref={studioRef}
        onStatsChange={setStats}
        onPlaybackChange={setPlayback}
        onSelectedJointChange={setSelectedJoint}
        onCustomJointsStateChange={setHasCustomJoints}
        onError={(msg) => {
          if (msg) showNotice(msg, 'error');
        }}
      />

      {/* Minimal top-left studio title wordmark */}
      <header className="pointer-events-none fixed left-5 top-4 z-10 max-w-[70vw]">
        <h1
          className={`text-base font-semibold tracking-tight ${
            isDark ? 'text-zinc-100' : 'text-zinc-900'
          }`}
        >
          Estúdio Arara 3D
        </h1>
        {stats && (
          <p
            className={`mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs ${
              isDark ? 'text-zinc-400' : 'text-zinc-600'
            }`}
          >
            <span className="truncate max-w-[260px]">{stats.name}</span>
            <span aria-hidden="true">·</span>
            <span>
              {editJointsMode && selectedJoint
                ? `Arraste as setas: ${getJointLabel(selectedJoint)}`
                : stats.source === 'demo'
                  ? 'Prévia interativa'
                  : 'Auto-rig ativo'}
            </span>
          </p>
        )}
      </header>

      {notice && (
        <div
          className={`pointer-events-none fixed right-5 top-4 z-30 rounded-lg border px-3.5 py-2 text-xs font-medium shadow-md ${
            notice.kind === 'error'
              ? 'border-red-500/30 bg-red-600 text-white'
              : isDark
                ? 'border-white/15 bg-[#1b1f27] text-zinc-100'
                : 'border-zinc-900/10 bg-white text-zinc-900'
          }`}
        >
          {notice.text}
        </div>
      )}

      {dragOver && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[#c81e1e]/12 p-6">
          <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-[#c81e1e] bg-white/95 px-10 py-8 text-center shadow-xl">
            <Upload className="h-8 w-8 text-[#c81e1e]" />
            <p className="mt-3 text-base font-semibold text-zinc-900">
              Solte seu arquivo GLB aqui
            </p>
            <p className="mt-1 text-xs text-zinc-600">
              O esqueleto e as animações serão aplicados automaticamente
            </p>
          </div>
        </div>
      )}

      <ControlDock
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed((v) => !v)}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        species={species}
        onSpeciesChange={handleSpeciesChange}
        animalId={animalId}
        onAnimalChange={handleAnimalChange}
        preset={preset}
        onPresetChange={handlePresetChange}
        params={params}
        onParamsChange={handleParamsChange}
        playback={playback}
        onTogglePlay={handleTogglePlay}
        onScrub={handleScrub}
        rigConfig={rigConfig}
        onRigConfigChange={handleRigConfigChange}
        onResetRig={handleResetRig}
        showSkeleton={showSkeleton}
        onToggleSkeleton={handleToggleSkeleton}
        restPoseMode={restPoseMode}
        onToggleRestPose={handleToggleRestPose}
        editJointsMode={editJointsMode}
        onToggleEditJoints={handleToggleEditJoints}
        selectedJoint={selectedJoint}
        onSelectJoint={handleSelectJoint}
        symmetry={symmetry}
        onToggleSymmetry={handleToggleSymmetry}
        hasCustomJoints={hasCustomJoints}
        onCenterMidline={handleCenterMidline}
        onResetCustomJoints={handleResetCustomJoints}
        onApplyAndAnimate={handleApplyAndAnimate}
        cameraPreset={cameraPreset}
        onCameraPresetChange={handleCameraPresetChange}
        theme={theme}
        onThemeChange={handleThemeChange}
        stats={stats}
        onUploadClick={() => fileInputRef.current?.click()}
        onSaveProject={handleSaveProject}
        onLoadProjectClick={() => projectInputRef.current?.click()}
        onRestoreDemo={handleRestoreDemo}
        onExportGlb={handleExportGlb}
        onOpenSnippet={() => setSnippetOpen(true)}
        exporting={exporting}
        detectingAi={detectingAi}
        onDetectWithAi={handleDetectWithAi}
        onSerpentSegmentsChange={handleSerpentSegmentsChange}
        importedClips={importedClips}
        activeImportedClipId={activeImportedClipId}
        importingAnim={importingAnim}
        onImportAnimClick={() => refAnimInputRef.current?.click()}
        onSelectImportedClip={handleSelectImportedClip}
        onClearImportedClips={handleClearImportedClips}
      />

      <SnippetModal
        open={snippetOpen}
        onClose={() => setSnippetOpen(false)}
        fileName={stats?.name ?? 'Arara_Vermelha'}
        preset={preset}
        isDark={isDark}
      />
    </div>
  );
}
