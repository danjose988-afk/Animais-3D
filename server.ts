import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_IMAGE_CHARS = 3_500_000;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const VALID_SPECIES = new Set(['ave', 'anfibio', 'mamifero', 'reptil', 'peixe']);
const VALID_RIGS = new Set(['ave', 'anfibio', 'quadrupede', 'serpente', 'aquatico']);
const VALID_POSES = new Set(['reto', 'inclinado', 'enrolado']);
const VALID_ANIMALS = new Set([
  'arara_azul',
  'arara_vermelha',
  'perereca',
  'lobo_guara',
  'onca_pintada',
  'capivara',
  'elefante',
  'girafa',
  'leao',
  'jacare',
  'sucuri',
  'pirarucu',
  'boto_rosa',
]);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface IncomingView {
  mimeType?: unknown;
  data?: unknown;
}

function parseValidatedImage(view: unknown): { mime_type: string; data: string } | null {
  if (!view || typeof view !== 'object') return null;
  const v = view as IncomingView;
  if (typeof v.mimeType !== 'string' || !ALLOWED_MIME.has(v.mimeType)) return null;
  if (typeof v.data !== 'string' || v.data.length < 32 || v.data.length > MAX_IMAGE_CHARS) {
    return null;
  }
  const cleaned = v.data.replace(/^data:image\/[a-z+]+;base64,/i, '').trim();
  if (!/^[A-Za-z0-9+/=]+$/.test(cleaned)) return null;
  return { mime_type: v.mimeType, data: cleaned };
}

function clamp01Point(raw: unknown): { x: number; y: number } | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const p = raw as { x?: unknown; y?: unknown };
  if (typeof p.x !== 'number' || typeof p.y !== 'number') return undefined;
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return undefined;
  return {
    x: Math.max(0.02, Math.min(0.98, p.x)),
    y: Math.max(0.02, Math.min(0.98, p.y)),
  };
}

function pickPointsRecord(
  raw: unknown,
  keys: string[],
): Record<string, { x: number; y: number }> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const out: Record<string, { x: number; y: number }> = {};
  for (const k of keys) {
    const pt = clamp01Point(obj[k]);
    if (pt) out[k] = pt;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

const DETECTION_SCHEMA = {
  type: 'object',
  properties: {
    detectedName: {
      type: 'string',
      description: 'Nome comum do animal em português (ex.: Sucuri, Jiboia, Arara-azul, Onça-pintada).',
    },
    species: {
      type: 'string',
      enum: ['ave', 'anfibio', 'mamifero', 'reptil', 'peixe'],
    },
    animalId: {
      type: 'string',
      enum: [
        'arara_azul',
        'arara_vermelha',
        'perereca',
        'lobo_guara',
        'onca_pintada',
        'capivara',
        'elefante',
        'girafa',
        'leao',
        'jacare',
        'sucuri',
        'pirarucu',
        'boto_rosa',
      ],
    },
    rigType: {
      type: 'string',
      enum: ['ave', 'anfibio', 'quadrupede', 'serpente', 'aquatico'],
    },
    pose: {
      type: 'string',
      enum: ['reto', 'inclinado', 'enrolado'],
    },
    confidence: {
      type: 'number',
      description: 'Confiança de 0 a 1.',
    },
    notes: {
      type: 'string',
      description: 'Observação curta (1 frase em português) sobre o encaixe sugerido.',
    },
    recommendedSerpentSegments: {
      type: 'integer',
      description: 'Se for cobra/serpente, quantidade recomendada de pontos entre 7 e 24 conforme comprimento e enrolamento.',
    },
    topPoints: {
      type: 'object',
      description: 'Coordenadas normalizadas (x, y de 0 a 1; 0,0 canto superior esquerdo) na vista de TOPO.',
      properties: {
        head: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
        neck: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
        spine: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
        tail: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
        wingL: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
        wingR: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
        armL: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
        armR: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
        legL: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
        legR: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
        finL: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
        finR: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
      },
    },
    sidePoints: {
      type: 'object',
      description: 'Coordenadas normalizadas (x, y de 0 a 1; 0,0 canto superior esquerdo) na vista LATERAL.',
      properties: {
        head: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
        neck: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
        spine: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
        tail: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
        frontFoot: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
        backFoot: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
        dorsalFin: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
      },
    },
    serpentPathTop: {
      type: 'array',
      description: 'Se for cobra/serpente: lista ORDENADA de 8 a 18 pontos (x, y de 0 a 1) na vista de TOPO seguindo exatamente o centro do corpo da CABEÇA até a PONTA DA CAUDA.',
      items: {
        type: 'object',
        properties: {
          x: { type: 'number' },
          y: { type: 'number' },
        },
        required: ['x', 'y'],
      },
    },
  },
  required: ['detectedName', 'species', 'animalId', 'rigType', 'pose', 'confidence', 'notes'],
};

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10mb' }));

  app.post('/api/detect-animal', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Chave da IA não configurada no servidor (Settings > Secrets).',
        });
        return;
      }

      const body = req.body as {
        top?: unknown;
        side?: unknown;
        front?: unknown;
        modelName?: unknown;
      };

      const topImg = parseValidatedImage(body?.top);
      const sideImg = parseValidatedImage(body?.side);
      const frontImg = parseValidatedImage(body?.front);

      if (!topImg || !sideImg || !frontImg) {
        res.status(400).json({
          error: 'As 3 vistas do modelo 3D (topo, lateral e frente) são obrigatórias e devem estar em formato de imagem válido.',
        });
        return;
      }

      const safeName =
        typeof body.modelName === 'string'
          ? body.modelName.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120)
          : '';

      const prompt = [
        'Você é um especialista em anatomia animal 3D e rigging automático para jogos.',
        'Recebeu 3 vistas ortográficas quadradas (512x512) do MESMO modelo 3D:',
        '- Imagem 1: TOPO (eixo X horizontal, eixo Z vertical)',
        '- Imagem 2: LATERAL',
        '- Imagem 3: FRENTE',
        safeName ? `Nome do arquivo (apenas pista): "${safeName}".` : '',
        'Identifique o animal mais próximo no catálogo:',
        '- Aves (ave / ave): arara_azul, arara_vermelha',
        '- Anfíbios (anfibio / anfibio): perereca',
        '- Mamíferos (mamifero / quadrupede): lobo_guara, onca_pintada, capivara, elefante, girafa, leao',
        '- Répteis quadrúpedes (reptil / quadrupede): jacare',
        '- Répteis serpentes (reptil / serpente): sucuri',
        '- Peixes / aquáticos (peixe / aquatico): pirarucu, boto_rosa',
        'Coordenadas normalizadas: x=0 borda esquerda, x=1 borda direita, y=0 topo, y=1 base.',
        'Se o animal for cobra/serpente:',
        '- Defina rigType="serpente", species="reptil", animalId="sucuri".',
        '- Informe pose="enrolado" se fizer curvas em S/espiral, ou "reto" se estiver esticada.',
        '- Em recommendedSerpentSegments, indique entre 10 e 24 pontos para cobras longas/enroladas (7 a 10 para curtas).',
        '- Preencha serpentPathTop com pontos ordenados da CABEÇA até a PONTA DA CAUDA seguindo o meio exato do corpo na Imagem 1 (TOPO).',
        'Para os demais animais, preencha topPoints e sidePoints com precisão no centro de cada parte anatômica visível.',
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: [
          { type: 'text', text: 'Imagem 1 — Vista de TOPO:' },
          { type: 'image', mime_type: topImg.mime_type, data: topImg.data },
          { type: 'text', text: 'Imagem 2 — Vista LATERAL:' },
          { type: 'image', mime_type: sideImg.mime_type, data: sideImg.data },
          { type: 'text', text: 'Imagem 3 — Vista de FRENTE:' },
          { type: 'image', mime_type: frontImg.mime_type, data: frontImg.data },
          { type: 'text', text: prompt },
        ],
        system_instruction:
          'Responda exclusivamente com JSON válido seguindo o schema fornecido, com coordenadas normalizadas precisas entre 0 e 1.',
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: DETECTION_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'A IA não retornou uma análise válida para este modelo.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const species =
        typeof parsed.species === 'string' && VALID_SPECIES.has(parsed.species)
          ? parsed.species
          : 'reptil';
      const rigType =
        typeof parsed.rigType === 'string' && VALID_RIGS.has(parsed.rigType)
          ? parsed.rigType
          : species === 'ave'
            ? 'ave'
            : species === 'anfibio'
              ? 'anfibio'
              : species === 'peixe'
                ? 'aquatico'
                : 'quadrupede';
      const animalId =
        typeof parsed.animalId === 'string' && VALID_ANIMALS.has(parsed.animalId)
          ? parsed.animalId
          : rigType === 'serpente'
            ? 'sucuri'
            : rigType === 'ave'
              ? 'arara_azul'
              : rigType === 'anfibio'
                ? 'perereca'
                : rigType === 'aquatico'
                  ? 'pirarucu'
                  : 'onca_pintada';
      const pose =
        typeof parsed.pose === 'string' && VALID_POSES.has(parsed.pose)
          ? parsed.pose
          : 'reto';
      const confidence =
        typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
          ? Math.max(0, Math.min(1, parsed.confidence))
          : 0.7;

      const rawPath = Array.isArray(parsed.serpentPathTop) ? parsed.serpentPathTop : [];
      const serpentPathTop = rawPath
        .map(clamp01Point)
        .filter((p): p is { x: number; y: number } => Boolean(p))
        .slice(0, 30);

      const recommendedSerpentSegments =
        typeof parsed.recommendedSerpentSegments === 'number' &&
        Number.isFinite(parsed.recommendedSerpentSegments)
          ? Math.max(7, Math.min(30, Math.round(parsed.recommendedSerpentSegments)))
          : undefined;

      res.json({
        detectedName:
          typeof parsed.detectedName === 'string' && parsed.detectedName.trim()
            ? parsed.detectedName.trim().slice(0, 80)
            : 'Animal',
        species,
        animalId,
        rigType,
        pose,
        confidence,
        notes:
          typeof parsed.notes === 'string' ? parsed.notes.trim().slice(0, 200) : '',
        recommendedSerpentSegments,
        topPoints: pickPointsRecord(parsed.topPoints, [
          'head',
          'neck',
          'spine',
          'tail',
          'wingL',
          'wingR',
          'armL',
          'armR',
          'legL',
          'legR',
          'finL',
          'finR',
        ]),
        sidePoints: pickPointsRecord(parsed.sidePoints, [
          'head',
          'neck',
          'spine',
          'tail',
          'frontFoot',
          'backFoot',
          'dorsalFin',
        ]),
        serpentPathTop: serpentPathTop.length >= 2 ? serpentPathTop : undefined,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Erro em /api/detect-animal:', msg);
      const statusMatch = (err as { status?: number })?.status;
      if (statusMatch === 429 || /RESOURCE_EXHAUSTED|429/i.test(msg)) {
        res.status(429).json({
          error: 'Limite de requisições da IA atingido. Tente novamente em instantes ou verifique o plano da chave em Settings > Secrets.',
        });
        return;
      }
      if (statusMatch === 403 || statusMatch === 400 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(msg)) {
        res.status(403).json({
          error: 'Não foi possível validar a chave da IA. Confira Settings > Secrets.',
        });
        return;
      }
      res.status(500).json({
        error: 'Não foi possível analisar o animal com a IA agora. Tente novamente.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (indexFile.startsWith(distDir + path.sep) && fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
