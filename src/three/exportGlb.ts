import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

export interface ExportGlbResult {
  fileName: string;
  sizeBytes: number;
  clipsCount: number;
}

/**
 * Exports the current rigged 3D object with embedded AnimationClips as a binary .glb file
 * ready for Three.js, Babylon.js, PlayCanvas, Unity, or Godot.
 */
export async function exportModelToGlb(
  object: THREE.Object3D,
  animations: THREE.AnimationClip[],
  baseName: string,
): Promise<ExportGlbResult> {
  const exporter = new GLTFExporter();

  const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      object,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          const json = JSON.stringify(result);
          resolve(new TextEncoder().encode(json).buffer);
        }
      },
      (err) => reject(err),
      {
        binary: true,
        animations,
        onlyVisible: true,
      },
    );
  });

  const cleanName = baseName
    .replace(/\.(glb|gltf)$/i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'arara';

  const fileName = `${cleanName}_animada.glb`;
  const blob = new Blob([arrayBuffer], { type: 'model/gltf-binary' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => URL.revokeObjectURL(url), 4000);

  return {
    fileName,
    sizeBytes: arrayBuffer.byteLength,
    clipsCount: animations.length,
  };
}

/** Ready-to-use Three.js snippet for loading the exported animated GLB in a web game */
export function getWebGameSnippet(fileName: string, clipName: string): string {
  return `import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
let mixer;

loader.load('./${fileName}', (gltf) => {
  const arara = gltf.scene;
  scene.add(arara);

  mixer = new THREE.AnimationMixer(arara);
  const clip = THREE.AnimationClip.findByName(gltf.animations, '${clipName}');
  const action = mixer.clipAction(clip ?? gltf.animations[0]);

  // Para transições (Arara_Pousar / Arara_Decolar), rode uma vez e mantenha o final:
  if (clip?.name === 'Arara_Pousar' || clip?.name === 'Arara_Decolar') {
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
  }
  action.play();
});

// No loop do seu jogo (requestAnimationFrame):
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (mixer) mixer.update(dt);
  renderer.render(scene, camera);
}`;
}
