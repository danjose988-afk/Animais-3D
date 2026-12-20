import { Check, Copy, X } from 'lucide-react';
import { useState } from 'react';
import { getWebGameSnippet } from '../three/exportGlb';
import { ANIMATION_PRESETS, AnimationPresetId } from '../types';

interface SnippetModalProps {
  open: boolean;
  onClose: () => void;
  fileName: string;
  preset: AnimationPresetId;
  isDark: boolean;
}

export function SnippetModal({ open, onClose, fileName, preset, isDark }: SnippetModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const cleanFile = fileName
    .replace(/\.(glb|gltf)$/i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'arara';
  const exportedName = `${cleanFile}_animada.glb`;
  const clipName = ANIMATION_PRESETS.find((p) => p.id === preset)?.clipName ?? 'Arara_Voo';
  const code = getWebGameSnippet(exportedName, clipName);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="snippet-title"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-xl rounded-xl border p-5 shadow-2xl ${
          isDark
            ? 'border-white/12 bg-[#1b1f27] text-zinc-100'
            : 'border-zinc-900/12 bg-white text-zinc-900'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="snippet-title" className="text-base font-semibold tracking-tight">
              Código para seu jogo web
            </h2>
            <p className={`mt-1 text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
              Cole este trecho em Three.js após exportar o arquivo <span className="font-mono">{exportedName}</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`rounded-lg p-1.5 transition-colors ${
              isDark ? 'text-zinc-400 hover:bg-white/10 hover:text-white' : 'text-zinc-500 hover:bg-zinc-900/8 hover:text-zinc-900'
            }`}
            aria-label="Fechar janela de código"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <pre
          className={`mt-4 max-h-[320px] overflow-auto rounded-lg border p-3.5 font-mono text-[12px] leading-relaxed ${
            isDark
              ? 'border-white/10 bg-[#111318] text-zinc-200'
              : 'border-zinc-900/10 bg-zinc-950 text-zinc-100'
          }`}
        >
          <code>{code}</code>
        </pre>

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              isDark
                ? 'border-white/12 text-zinc-300 hover:bg-white/8'
                : 'border-zinc-900/12 text-zinc-700 hover:bg-zinc-900/5'
            }`}
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1.5 rounded-lg bg-[#c81e1e] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#ad1818]"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copiado' : 'Copiar código'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
