'use client';

import { useEffect, useRef, useState } from 'react';

const SIZE_PRESETS = [10, 20, 50, 100, 200];
const DIM_PRESETS = [
  { label: 'Keep original size', w: 0, h: 0 },
  { label: 'Passport photo 3.5 × 4.5 cm (413 × 531 px)', w: 413, h: 531 },
  { label: 'Photo 200 × 230 px', w: 200, h: 230 },
  { label: 'Signature 140 × 60 px', w: 140, h: 60 },
  { label: 'Signature 350 × 150 px', w: 350, h: 150 },
  { label: 'Custom…', w: -1, h: -1 },
];

type Result = { url: string; bytes: number; width: number; height: number };

function toBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode image'))), 'image/jpeg', quality),
  );
}

/** Draw the image (center-cropped to the target shape when both sides are given) on a white background. */
function draw(img: ImageBitmap, outW: number, outH: number) {
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);
  const targetRatio = outW / outH;
  const srcRatio = img.width / img.height;
  let sx = 0, sy = 0, sw = img.width, sh = img.height;
  if (srcRatio > targetRatio) { sw = img.height * targetRatio; sx = (img.width - sw) / 2; }
  else if (srcRatio < targetRatio) { sh = img.width / targetRatio; sy = (img.height - sh) / 2; }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
  return canvas;
}

/**
 * Find the best-looking JPEG that is at or below the target size:
 * binary-search the quality, and if even low quality is too big, shrink the
 * dimensions a little and try again (only when the user did not fix the size).
 */
async function compress(img: ImageBitmap, targetBytes: number, fixedW: number, fixedH: number): Promise<Blob> {
  let w = fixedW || img.width;
  let h = fixedH || (fixedW ? Math.round((img.height / img.width) * fixedW) : img.height);
  const MAX_SIDE = 2500;
  if (!fixedW && Math.max(w, h) > MAX_SIDE) { const s = MAX_SIDE / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); }

  for (let attempt = 0; attempt < 25; attempt++) {
    const canvas = draw(img, w, h);
    let lo = 0.05, hi = 0.95, best: Blob | null = null;
    const top = await toBlob(canvas, hi);
    if (top.size <= targetBytes) return top;
    for (let i = 0; i < 8; i++) {
      const mid = (lo + hi) / 2;
      const b = await toBlob(canvas, mid);
      if (b.size <= targetBytes) { best = b; lo = mid; } else { hi = mid; }
    }
    if (best) return best;
    const lowest = await toBlob(canvas, 0.05);
    if (fixedW && fixedH) return lowest; // user fixed pixel size; return the smallest we can make
    if (lowest.size <= targetBytes) return lowest;
    w = Math.max(Math.round(w * 0.85), 16);
    h = Math.max(Math.round(h * 0.85), 16);
  }
  return toBlob(draw(img, w, h), 0.05);
}

export function PhotoResizeKb() {
  const [file, setFile] = useState<File | null>(null);
  const [target, setTarget] = useState(20);
  const [dimIndex, setDimIndex] = useState(0);
  const [customW, setCustomW] = useState(300);
  const [customH, setCustomH] = useState(300);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const preset = DIM_PRESETS[dimIndex];
  const fixedW = preset.w === -1 ? customW : preset.w;
  const fixedH = preset.h === -1 ? customH : preset.h;

  async function run(f: File | null = file) {
    if (!f) return;
    setBusy(true);
    setError('');
    try {
      const img = await createImageBitmap(f);
      const blob = await compress(img, target * 1024, fixedW, fixedH);
      const probe = await createImageBitmap(blob);
      setResult({ url: URL.createObjectURL(blob), bytes: blob.size, width: probe.width, height: probe.height });
      if (blob.size > target * 1024) setError(`At ${fixedW} × ${fixedH} px the smallest possible file is ${(blob.size / 1024).toFixed(1)} KB. Choose a smaller pixel size or a bigger KB limit.`);
    } catch {
      setError('This file could not be read. Please choose a JPG, PNG or WebP image.');
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  function pick(f: File | undefined) {
    if (!f) return;
    setFile(f);
    setResult(null);
    void run(f);
  }

  const baseName = file?.name.replace(/\.[^.]+$/, '') || 'photo';

  return (
    <div className="space-y-5">
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files[0]); }}
        className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center ${dragging ? 'border-teal-500 bg-teal-50' : 'border-slate-300 bg-slate-50'}`}
      >
        <p className="font-medium text-slate-800">{file ? file.name : 'Choose a photo or signature'}</p>
        <p className="mt-1 text-sm text-slate-500">
          {file ? `Original: ${(file.size / 1024).toFixed(1)} KB` : 'JPG, PNG or WebP. It stays on your device.'}
        </p>
        <button type="button" className="primary-button mt-4 inline-flex" onClick={() => inputRef.current?.click()}>
          {file ? 'Choose another image' : 'Select image'}
        </button>
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      </div>

      <div>
        <p className="text-sm font-medium text-slate-700">Maximum file size</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          {SIZE_PRESETS.map((kb) => (
            <button key={kb} type="button" onClick={() => setTarget(kb)}
              className={`chip-button ${target === kb ? 'border-teal-600 bg-teal-50 text-teal-800' : ''}`}>
              {kb} KB
            </button>
          ))}
          <label className="flex items-center gap-2 text-sm text-slate-600">
            Other
            <input aria-label="Custom size in KB" className="native-input w-24" type="number" min={2} value={target}
              onChange={(e) => setTarget(Math.max(Number(e.target.value), 2))} />
            KB
          </label>
        </div>
      </div>

      <label className="block text-sm font-medium text-slate-700">
        Size in pixels
        <select className="native-input mt-1.5" value={dimIndex} onChange={(e) => setDimIndex(Number(e.target.value))}>
          {DIM_PRESETS.map((d, i) => <option key={d.label} value={i}>{d.label}</option>)}
        </select>
      </label>
      {preset.w === -1 && (
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm font-medium text-slate-700">Width (px)
            <input className="native-input mt-1.5" type="number" min={16} value={customW} onChange={(e) => setCustomW(Number(e.target.value))} />
          </label>
          <label className="text-sm font-medium text-slate-700">Height (px)
            <input className="native-input mt-1.5" type="number" min={16} value={customH} onChange={(e) => setCustomH(Number(e.target.value))} />
          </label>
        </div>
      )}

      <button type="button" className="primary-button flex w-full" disabled={!file || busy} onClick={() => run()}>
        {busy ? 'Resizing…' : 'Resize image'}
      </button>

      {error && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{error}</p>}

      {result && (
        <div className="grid gap-4 rounded-xl border border-slate-200 p-4 sm:grid-cols-[160px_1fr] sm:items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={result.url} alt="Resized preview" className="mx-auto max-h-48 rounded-lg border border-slate-200 object-contain" />
          <div>
            <p className="text-2xl font-bold text-teal-700">{(result.bytes / 1024).toFixed(1)} KB</p>
            <p className="text-sm text-slate-600">{result.width} × {result.height} px · JPG</p>
            <a href={result.url} download={`${baseName}-${target}kb.jpg`} className="primary-button mt-3 inline-flex">
              Download image
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
