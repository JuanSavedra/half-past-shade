// Console performance probe, enabled by `?perf` in development and production builds alike. Every interval it
// prints one console.table row: frame times, fps, renderer counters, and the automatic quality level. Nothing is
// drawn on screen and nothing here is player text.
import { QUALITY } from '../config.js';

/**
 * @param {import('three').WebGLRenderer} renderer
 * @param {{ search: string, intervalSeconds?: number }} options
 * @returns {null | {
 *   frame(frameMs: number, quality: import('../app/quality.js').QualityState, stageId: string): void,
 *   dispose(): void,
 * }} null unless `?perf` is present, so the normal path costs nothing.
 */
export function createPerfProbe(renderer, { search, intervalSeconds = QUALITY.probeIntervalSeconds }) {
  if (!new URLSearchParams(search).has('perf')) return null;
  // Preallocated window: about 2 minutes at 144 Hz before samples are dropped, far beyond the 5 s interval.
  const frames = new Float64Array(16384);
  let count = 0;
  let windowMs = 0;
  let maxMs = 0;
  let discarded = 0;
  let maxCalls = 0;
  let maxTriangles = 0;
  console.info(
    `[perf] probe on: one row every ${intervalSeconds} s (frame times in ms; calls/triangles: max per frame)`,
  );

  function report(quality, stageId) {
    const sorted = frames.subarray(0, count).sort();
    const mean = sorted.reduce((sum, value) => sum + value, 0) / count;
    const median = sorted[Math.floor(count / 2)];
    const { memory, programs } = renderer.info;
    console.table([
      {
        stageId,
        fpsMedian: Number((1000 / median).toFixed(1)),
        frameMeanMs: Number(mean.toFixed(2)),
        frameP99Ms: Number(sorted[Math.min(count - 1, Math.floor(count * 0.99))].toFixed(2)),
        frameMaxMs: Number(maxMs.toFixed(2)),
        discarded,
        calls: maxCalls,
        triangles: maxTriangles,
        geometries: memory.geometries,
        textures: memory.textures,
        programs: programs?.length ?? 0,
        pixelRatio: renderer.getPixelRatio(),
        qualityMode: quality.mode,
        qualityLevel: quality.level,
        allowsCrt: quality.allowsCrt,
      },
    ]);
    count = 0;
    windowMs = 0;
    maxMs = 0;
    discarded = 0;
    maxCalls = 0;
    maxTriangles = 0;
  }

  return {
    frame(frameMs, quality, stageId) {
      // renderer.info.render is reset by each render() call; read right after this frame's single render.
      maxCalls = Math.max(maxCalls, renderer.info.render.calls);
      maxTriangles = Math.max(maxTriangles, renderer.info.render.triangles);
      if (!(frameMs > 0)) return;
      if (frameMs > QUALITY.maxSampleMs) {
        // Tab switches and breakpoints; counted so a real long hitch is still visible.
        discarded += 1;
        return;
      }
      if (count < frames.length) frames[count++] = frameMs;
      maxMs = Math.max(maxMs, frameMs);
      windowMs += frameMs;
      if (windowMs >= intervalSeconds * 1000 && count > 0) report(quality, stageId);
    },
    dispose() {
      count = 0;
    },
  };
}
