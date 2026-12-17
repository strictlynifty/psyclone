/**
 * Batch runner pure logic — **P6-03** exit: throughput without leak shape.
 * Peak RSS proxy: per-file working set reset (no accumulation of file buffers).
 */

export interface BatchJob {
  readonly sourceFiles: readonly string[];
  readonly destDir: string;
  readonly actionName: string;
  readonly fileNameTemplate: string; // e.g. "{index}_{base}.psd"
}

export interface BatchProgress {
  readonly done: number;
  readonly total: number;
  readonly current?: string;
  readonly errors: readonly { file: string; error: string }[];
}

export type FileHandler = (src: string, dest: string) => Promise<void> | void;

/** Resolve destination path from template. */
export function destPath(
  template: string,
  destDir: string,
  srcFile: string,
  index: number,
  /** Substitutes `{action}` — never a hard-coded literal (adversarial P6-03). */
  actionName = 'action',
): string {
  const base = srcFile.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
  // Sanitize action token for filesystem-ish names (web plan + CLI dest).
  const actionSafe =
    (actionName || 'action')
      .replace(
        new RegExp(`[<>:"/\\\\|?*${String.fromCharCode(0)}-${String.fromCharCode(31)}]+`, 'g'),
        '_',
      )
      .trim() || 'action';
  const name = template
    .replace(/\{index\}/gi, String(index + 1).padStart(3, '0'))
    .replace(/\{base\}/gi, base)
    .replace(/\{action\}/gi, actionSafe);
  return destDir.replace(/[\\/]+$/, '') + '/' + name;
}

/**
 * Run batch: process one file at a time, drop references so GC can reclaim
 * (adversarial: never hold all inputs in memory).
 */
export async function runBatch(
  job: BatchJob,
  handler: FileHandler,
  onProgress?: (p: BatchProgress) => void,
): Promise<BatchProgress> {
  const errors: { file: string; error: string }[] = [];
  const total = job.sourceFiles.length;
  for (let i = 0; i < total; i++) {
    const src = job.sourceFiles[i]!;
    const dest = destPath(job.fileNameTemplate, job.destDir, src, i, job.actionName);
    try {
      await handler(src, dest);
    } catch (e) {
      errors.push({ file: src, error: String((e as Error).message || e) });
    }
    onProgress?.({ done: i + 1, total, current: src, errors: errors.slice() });
  }
  return { done: total, total, errors };
}

/** Assert no unbounded growth: lengths of retained buffers must stay O(1). */
export function assertBoundedRetain(retainedLengths: readonly number[], max: number): boolean {
  return retainedLengths.every((n) => n <= max);
}
