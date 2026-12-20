import * as THREE from 'three';

function createSeededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface MacawTextureSet {
  faceMap: THREE.CanvasTexture;
  bodyPlumageMap: THREE.CanvasTexture;
  featherBumpMap: THREE.CanvasTexture;
  featherBlueMap: THREE.CanvasTexture;
  featherGoldMap: THREE.CanvasTexture;
  featherRedMap: THREE.CanvasTexture;
  featherTailMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  floorRingMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeFeatherTexture(
  baseStops: [number, string][],
  shaftColor: string,
  tipEdgeColor: string,
  maxAnisotropy: number,
  seed: number,
): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRandom(seed);

  // Base gradient from feather root (bottom) to tip (top)
  const grad = ctx.createLinearGradient(0, h, 0, 0);
  for (const [stop, color] of baseStops) {
    grad.addColorStop(stop, color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft lateral vane darkening toward outer edges
  const sideGrad = ctx.createLinearGradient(0, 0, w, 0);
  sideGrad.addColorStop(0, 'rgba(8, 12, 22, 0.28)');
  sideGrad.addColorStop(0.22, 'rgba(0, 0, 0, 0)');
  sideGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.08)');
  sideGrad.addColorStop(0.78, 'rgba(0, 0, 0, 0)');
  sideGrad.addColorStop(1, 'rgba(8, 12, 22, 0.28)');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, w, h);

  // Fine barbule striations angled away from the central rachis
  ctx.lineWidth = 1.1;
  for (let y = 0; y < h; y += 3) {
    const alpha = 0.08 + rand() * 0.14;
    const isLight = rand() > 0.55;
    ctx.strokeStyle = isLight
      ? `rgba(255, 255, 255, ${alpha * 0.55})`
      : `rgba(10, 10, 18, ${alpha})`;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, y);
    ctx.lineTo(0, y - 16);
    ctx.moveTo(w * 0.5, y);
    ctx.lineTo(w, y - 16);
    ctx.stroke();
  }

  // Darken outer feather tip subtly
  const tipGrad = ctx.createLinearGradient(0, 0, 0, h * 0.2);
  tipGrad.addColorStop(0, tipEdgeColor);
  tipGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = tipGrad;
  ctx.fillRect(0, 0, w, h * 0.22);

  // Central rachis shaft
  ctx.strokeStyle = shaftColor;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h);
  ctx.lineTo(w * 0.5, 6);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeBodyPlumageTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRandom(42);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#c81c14');
  grad.addColorStop(0.5, '#b61410');
  grad.addColorStop(1, '#8c0e0c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Layered overlapping scarlet body contour feathers
  const rows = 14;
  const cols = 10;
  for (let r = 0; r < rows; r++) {
    const cy = (r / rows) * size;
    const offset = r % 2 === 0 ? 0 : size / cols / 2;
    for (let c = -1; c <= cols; c++) {
      const cx = c * (size / cols) + offset;
      const shade = rand() * 0.16 - 0.08;
      const rr = Math.min(255, Math.max(0, Math.round(205 + shade * 160)));
      const gg = Math.min(255, Math.max(0, Math.round(28 + shade * 60)));
      const bb = Math.min(255, Math.max(0, Math.round(20 + shade * 40)));
      ctx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 15, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(72, 6, 6, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy + 2, 12, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeFeatherBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRandom(99);

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 2) {
    const v = Math.round(112 + rand() * 38);
    ctx.strokeStyle = `rgb(${v},${v},${v})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, y);
    ctx.lineTo(0, y - 14);
    ctx.moveTo(w * 0.5, y);
    ctx.lineTo(w, y - 14);
    ctx.stroke();
  }

  // Raised central shaft
  ctx.strokeStyle = '#d4d4d4';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h);
  ctx.lineTo(w * 0.5, 4);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeFacePatchTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#efe9df';
  ctx.fillRect(0, 0, size, size);

  // Subtle warm skin shading
  const rad = ctx.createRadialGradient(size * 0.45, size * 0.5, 16, size * 0.5, size * 0.5, size * 0.58);
  rad.addColorStop(0, '#f7f2ea');
  rad.addColorStop(0.75, '#e8dfd1');
  rad.addColorStop(1, '#d3c2ae');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  // Iconic Scarlet Macaw delicate red bristle rows around the eye cheek patch
  ctx.strokeStyle = 'rgba(178, 32, 24, 0.58)';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([4, 5]);
  for (let i = 0; i < 6; i++) {
    const y = 64 + i * 24;
    ctx.beginPath();
    ctx.moveTo(18, y + 6);
    ctx.quadraticCurveTo(size * 0.5, y - 12, size - 18, y + 10);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.34)');
  grad.addColorStop(0.45, 'rgba(15, 23, 42, 0.14)');
  grad.addColorStop(0.8, 'rgba(15, 23, 42, 0.03)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeFloorRingTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Subtle concentric drafting rings for spatial reference
  const radii = [150, 260, 370, 470];
  for (let i = 0; i < radii.length; i++) {
    ctx.strokeStyle = i === 2 ? 'rgba(15, 23, 42, 0.12)' : 'rgba(15, 23, 42, 0.065)';
    ctx.lineWidth = i === 2 ? 2 : 1.5;
    ctx.beginPath();
    ctx.arc(c, c, radii[i], 0, Math.PI * 2);
    ctx.stroke();
  }

  // Soft cardinal crosshairs
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.06)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(c - 490, c);
  ctx.lineTo(c + 490, c);
  ctx.moveTo(c, c - 490);
  ctx.lineTo(c, c + 490);
  ctx.stroke();

  // Subtle tick marks along the outer ring
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.11)';
  ctx.lineWidth = 1.5;
  for (let a = 0; a < 36; a++) {
    const rad = (a / 36) * Math.PI * 2;
    const inner = a % 3 === 0 ? 454 : 462;
    const outer = 470;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(rad) * inner, c + Math.sin(rad) * inner);
    ctx.lineTo(c + Math.cos(rad) * outer, c + Math.sin(rad) * outer);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createMacawTextures(renderer: THREE.WebGLRenderer): MacawTextureSet {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const faceMap = makeFacePatchTexture(maxAniso);
  const bodyPlumageMap = makeBodyPlumageTexture(maxAniso);
  const featherBumpMap = makeFeatherBumpTexture(maxAniso);

  const featherBlueMap = makeFeatherTexture(
    [
      [0, '#0b5c8c'],
      [0.35, '#137ab5'],
      [0.72, '#1f94cf'],
      [0.92, '#133a60'],
      [1, '#0c1b2d'],
    ],
    'rgba(10, 26, 48, 0.65)',
    'rgba(10, 16, 28, 0.55)',
    maxAniso,
    101,
  );

  const featherGoldMap = makeFeatherTexture(
    [
      [0, '#d89b0e'],
      [0.35, '#f0ba18'],
      [0.75, '#ffd43b'],
      [0.92, '#62a343'],
      [1, '#20728f'],
    ],
    'rgba(120, 72, 8, 0.45)',
    'rgba(16, 86, 98, 0.45)',
    maxAniso,
    202,
  );

  const featherRedMap = makeFeatherTexture(
    [
      [0, '#8d0e0a'],
      [0.45, '#c81c14'],
      [0.85, '#df2d1e'],
      [1, '#ec4d26'],
    ],
    'rgba(80, 10, 8, 0.45)',
    'rgba(240, 120, 32, 0.28)',
    maxAniso,
    303,
  );

  const featherTailMap = makeFeatherTexture(
    [
      [0, '#7d110d'],
      [0.32, '#ba2214'],
      [0.65, '#d35d1b'],
      [0.88, '#c78a20'],
      [1, '#9d6a12'],
    ],
    'rgba(70, 18, 10, 0.5)',
    'rgba(92, 48, 12, 0.35)',
    maxAniso,
    404,
  );

  const contactShadowMap = makeContactShadowTexture();
  const floorRingMap = makeFloorRingTexture(maxAniso);

  const all = [
    faceMap,
    bodyPlumageMap,
    featherBumpMap,
    featherBlueMap,
    featherGoldMap,
    featherRedMap,
    featherTailMap,
    contactShadowMap,
    floorRingMap,
  ];

  return {
    faceMap,
    bodyPlumageMap,
    featherBumpMap,
    featherBlueMap,
    featherGoldMap,
    featherRedMap,
    featherTailMap,
    contactShadowMap,
    floorRingMap,
    dispose: () => {
      for (const t of all) t.dispose();
    },
  };
}
