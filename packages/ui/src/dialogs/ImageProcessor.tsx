/**
 * Image Processor — **P6-04** (batch sibling).
 */
import type { ReactNode } from 'react';

export interface ImageProcessorProps {
  open: boolean;
  sourceFolder: string;
  saveAsJpeg: boolean;
  jpegQuality: number;
  onSource: (p: string) => void;
  onJpeg: (v: boolean) => void;
  onQuality: (q: number) => void;
  onRun: () => void;
  onCancel: () => void;
}

export function ImageProcessorDialog(p: ImageProcessorProps): ReactNode {
  if (!p.open) return null;
  return (
    <div role="dialog" data-testid="image-processor" aria-label="Image Processor">
      <label>
        Source folder
        <input value={p.sourceFolder} onChange={(e) => p.onSource(e.target.value)} />
      </label>
      <label>
        <input type="checkbox" checked={p.saveAsJpeg} onChange={(e) => p.onJpeg(e.target.checked)} />
        Save as JPEG
      </label>
      <label>
        Quality
        <input type="range" min={1} max={12} value={p.jpegQuality} onChange={(e) => p.onQuality(Number(e.target.value))} />
      </label>
      <button type="button" onClick={p.onCancel}>Cancel</button>
      <button type="button" onClick={p.onRun}>Run</button>
    </div>
  );
}
