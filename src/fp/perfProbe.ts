// A dev-only frame profiler, on with ?perf. The frame loop calls lap(name)
// after each piece of work, and the probe keeps the last WINDOW frames: how
// long each frame took, where its CPU time went, and, where the browser allows
// a timer query, how long the GPU spent drawing it. ` copies a report to paste
// into a bug or a chat; Shift+` starts the count again.
//
// A frame's interval is only known when the next one starts, so each frame's
// laps wait in `open` until then.

import type * as THREE from 'three';

const WINDOW = 1800;   // frames kept: about 30 s at 60 fps
const SLOW = 20;       // ms: a frame this long has visibly dropped below 60 fps
const HITCH = 34;      // ms: a frame this long is a hitch, and goes in the log
const HITCHES = 12;    // the worst kept
const BUCKETS = [SLOW, 25, 34, 50, Infinity]; // not 17: a 60 Hz frame drifts to 17.5 ms without being dropped

interface Hitch { at: number; ms: number; cpu: number; top: [string, number][] }

// Timer queries on the GPU, where the extension is offered (often not on Safari or Firefox).
class GpuTimer {
  private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private pending: { q: WebGLQuery; frame: number }[] = [];
  private active: WebGLQuery | null = null;

  constructor(private gl: WebGL2RenderingContext) {
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  }

  get available() { return this.ext !== null; }

  begin(frame: number) {
    const { gl, ext } = this;
    if (!ext || this.active || this.pending.length > 8) return;
    this.active = gl.createQuery();
    if (!this.active) return;
    gl.beginQuery(ext.TIME_ELAPSED_EXT, this.active);
    this.pending.push({ q: this.active, frame });
  }

  end() {
    if (!this.ext || !this.active) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.active = null;
  }

  // Results of earlier frames now ready, as [frame, ms].
  *poll(): Generator<[number, number]> {
    const { gl, ext } = this;
    if (!ext) return;
    const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT) as boolean;
    while (this.pending.length && this.pending[0].q !== this.active) {
      const { q, frame } = this.pending[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      const ns = gl.getQueryParameter(q, gl.QUERY_RESULT) as number;
      gl.deleteQuery(q);
      this.pending.shift();
      if (!disjoint) yield [frame, ns / 1e6];
    }
  }
}

export class PerfProbe {
  readonly el = document.createElement('pre');

  private frame = 0;          // frames recorded since the reset
  private resetAt = performance.now();
  private lastStart = 0;      // the current frame's rAF time
  private lapAt = 0;
  private laps = new Map<string, number>();
  private open: Map<string, number> | null = null; // the last frame's laps, awaiting its interval

  private intervals = new Float32Array(WINDOW);
  private cpu = new Float32Array(WINDOW);
  private gpuMs = new Float32Array(WINDOW).fill(NaN);
  private sections = new Map<string, Float32Array>();
  private worst = new Map<string, number>(); // since the reset
  private hitches: Hitch[] = [];

  private gpu: GpuTimer;
  private heap = { last: 0, grown: 0, gcs: 0, dropped: 0 };
  private shownAt = 0;
  private note = '';
  private noteUntil = 0;

  constructor(private renderer: THREE.WebGLRenderer, private context: () => Record<string, string>) {
    this.gpu = new GpuTimer(renderer.getContext() as WebGL2RenderingContext);
    Object.assign(this.el.style, {
      position: 'fixed', left: '16px', top: '120px', zIndex: '50', margin: '0', padding: '8px 10px',
      font: '11px/1.4 ui-monospace, Menlo, monospace', color: '#eee', background: '#000a', borderRadius: '6px',
      pointerEvents: 'none', whiteSpace: 'pre',
    });
    document.body.append(this.el);
    (window as unknown as { perfReport: () => string }).perfReport = () => this.report(); // from the console, too
    addEventListener('keydown', e => {
      if (e.code !== 'Backquote' || e.repeat || e.metaKey || e.ctrlKey) return;
      if (e.shiftKey) this.reset(); else void this.copy();
    }, true);
  }

  // At the top of the frame, with the rAF time.
  start(now: number) {
    const interval = now - this.lastStart;
    // Not the gap while the tab was hidden or the page stalled loading.
    if (this.lastStart && this.open && !document.hidden && interval < 1000) this.close(interval, this.open);
    this.open = null;
    this.lastStart = now;
    for (const [frame, ms] of this.gpu.poll()) {
      if (frame < this.frame && this.frame - frame < WINDOW) this.gpuMs[frame % WINDOW] = ms;
    }
    this.laps = new Map();
    this.lapAt = performance.now();
  }

  // The time since the last lap (or the start) goes to `name`; repeated names add up.
  lap(name: string) {
    const t = performance.now();
    this.laps.set(name, (this.laps.get(name) ?? 0) + t - this.lapAt);
    this.lapAt = t;
  }

  // Around the draw calls.
  gpuBegin() { this.gpu.begin(this.frame); }
  gpuEnd() { this.gpu.end(); }

  // At the bottom of the frame.
  end(now: number) {
    this.open = this.laps;
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    if (mem) {
      const used = mem.usedJSHeapSize, h = this.heap;
      if (h.last) {
        if (used < h.last) { h.gcs++; h.dropped += h.last - used; } else h.grown += used - h.last;
      }
      h.last = used;
    }
    if (now - this.shownAt > 250) { this.shownAt = now; this.show(); }
  }

  private close(interval: number, laps: Map<string, number>) {
    const i = this.frame % WINDOW;
    let cpu = 0;
    for (const ms of laps.values()) cpu += ms;
    this.intervals[i] = interval;
    this.cpu[i] = cpu;
    this.gpuMs[i] = NaN;
    for (const [name, ms] of laps) {
      if (!this.sections.has(name)) this.sections.set(name, new Float32Array(WINDOW));
      if (ms > (this.worst.get(name) ?? 0)) this.worst.set(name, ms);
    }
    for (const [name, arr] of this.sections) arr[i] = laps.get(name) ?? 0;
    if (interval >= HITCH) {
      const top = [...laps].sort((a, b) => b[1] - a[1]).slice(0, 3);
      this.hitches.push({ at: (performance.now() - this.resetAt) / 1000, ms: interval, cpu, top });
      this.hitches.sort((a, b) => b.ms - a.ms);
      this.hitches.length = Math.min(this.hitches.length, HITCHES);
    }
    this.frame++;
  }

  reset() {
    this.frame = 0;
    this.resetAt = performance.now();
    this.open = null;
    this.lastStart = 0;
    this.sections.clear();
    this.worst.clear();
    this.hitches = [];
    this.gpuMs.fill(NaN);
    this.heap = { last: 0, grown: 0, gcs: 0, dropped: 0 };
    this.flash('reset');
  }

  private async copy() {
    const text = this.report();
    try {
      await navigator.clipboard.writeText(text);
      this.flash('report copied');
    } catch {
      console.log(text);
      this.flash('couldn’t copy: report is in the console');
    }
  }

  private flash(note: string) {
    this.note = note;
    this.noteUntil = performance.now() + 2000;
    this.show();
  }

  private get count() { return Math.min(this.frame, WINDOW); }
  private recent(arr: Float32Array): number[] {
    const n = this.count, out: number[] = [];
    for (let k = 0; k < n; k++) out.push(arr[k]);
    return out;
  }

  private show() {
    const n = this.count;
    if (!n) { this.el.textContent = 'perf: waiting for frames'; return; }
    const iv = stats(this.recent(this.intervals)), cpu = stats(this.recent(this.cpu));
    const gpu = stats(this.recent(this.gpuMs).filter(Number.isFinite));
    const rows = [...this.sections].map(([name, arr]) => [name, mean(this.recent(arr))] as const)
      .sort((a, b) => b[1] - a[1]).slice(0, 6);
    const r = this.renderer.info.render;
    this.el.textContent = [
      `${fmt(1000 / iv.mean, 0)} fps · 1% low ${fmt(1000 / iv.p99, 0)} · ${pct(iv.over(SLOW))} slow`,
      `frame ${fmt(iv.mean)} p95 ${fmt(iv.p95)} max ${fmt(iv.max)}`,
      `cpu ${fmt(cpu.mean)} p95 ${fmt(cpu.p95)} · gpu ${gpu.n ? `${fmt(gpu.mean)} p95 ${fmt(gpu.p95)}` : 'n/a'}`,
      `${r.calls} calls · ${(r.triangles / 1e6).toFixed(2)}M tris`,
      ...rows.map(([name, ms]) => `  ${name.padEnd(12)} ${fmt(ms)}`),
      performance.now() < this.noteUntil ? `» ${this.note}` : '` copy report · ⇧` reset',
    ].join('\n');
  }

  report(): string {
    const n = this.count, secs = this.recent(this.intervals).reduce((a, b) => a + b, 0) / 1000;
    const iv = stats(this.recent(this.intervals)), cpu = stats(this.recent(this.cpu));
    const gpu = stats(this.recent(this.gpuMs).filter(Number.isFinite));
    const slowIdx: number[] = [];
    for (let k = 0; k < n; k++) if (this.intervals[k] >= SLOW) slowIdx.push(k);
    const r = this.renderer, info = r.info, gl = r.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpuName = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const canvas = r.domElement;
    const since = (performance.now() - this.resetAt) / 1000;
    const h = this.heap, mem = (performance as unknown as { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;

    const lines: string[] = [];
    const ctx = this.context();
    lines.push(`frontier-3d perf report · ${new Date().toISOString()}`);
    lines.push(`window: last ${n} frames (${fmt(secs, 1)} s) · ${fmt(since, 1)} s since reset`);
    lines.push(`url: ${location.search || '(none)'}`);
    for (const [k, v] of Object.entries(ctx)) lines.push(`${k}: ${v}`);
    lines.push(`browser: ${navigator.userAgent}`);
    lines.push(`gpu: ${gpuName} · timer query ${this.gpu.available ? 'yes' : 'no'}`);
    lines.push(`screen: ${innerWidth}×${innerHeight} css × ratio ${r.getPixelRatio()} = ${canvas.width}×${canvas.height} px · antialias ${gl.getContextAttributes()?.antialias ? 'on' : 'off'}`);
    lines.push(`renderer (last frame, both passes): ${info.render.calls} draw calls · ${info.render.triangles.toLocaleString()} triangles · ${info.render.points} points · ${info.render.lines} lines`);
    lines.push(`renderer memory: ${info.programs?.length ?? '?'} programs · ${info.memory.geometries} geometries · ${info.memory.textures} textures`);
    lines.push('');
    lines.push(`frame interval ms   mean ${fmt(iv.mean)} · p50 ${fmt(iv.p50)} · p95 ${fmt(iv.p95)} · p99 ${fmt(iv.p99)} · max ${fmt(iv.max)}`);
    lines.push(`fps                 mean ${fmt(1000 / iv.mean, 1)} · 1% low ${fmt(1000 / iv.p99, 1)}`);
    lines.push(`histogram           ${BUCKETS.map((b, k) => {
      const lo = k ? BUCKETS[k - 1] : 0;
      const label = b === Infinity ? `>${lo}` : `${lo}–${b}`;
      return `${label} ${pct(iv.between(lo, b))}`;
    }).join(' · ')}`);
    lines.push(`cpu in tick ms      mean ${fmt(cpu.mean)} · p95 ${fmt(cpu.p95)} · max ${fmt(cpu.max)} · interval minus cpu: mean ${fmt(iv.mean - cpu.mean)}`);
    lines.push(`gpu draw ms         ${gpu.n ? `mean ${fmt(gpu.mean)} · p95 ${fmt(gpu.p95)} · max ${fmt(gpu.max)} (${gpu.n} of ${n} frames measured)` : 'not available in this browser'}`);
    lines.push(mem
      ? `js heap             ${mb(mem.usedJSHeapSize)} used of ${mb(mem.jsHeapSizeLimit)} · allocating ~${mb(h.grown / Math.max(since, 0.001))}/s · ${h.gcs} collections seen, ${mb(h.dropped)} freed`
      : 'js heap             not available in this browser');
    lines.push('');
    lines.push(`cpu by section, ms (slow = frames ≥ ${SLOW} ms: ${slowIdx.length} of ${n})`);
    lines.push(`${'section'.padEnd(14)}${'mean'.padStart(7)}${'p95'.padStart(7)}${'max'.padStart(7)}${'worst*'.padStart(8)}${'slow'.padStart(8)}${'>4ms'.padStart(7)}`);
    const rows = [...this.sections].map(([name, arr]) => {
      const vals = this.recent(arr), s = stats(vals);
      const slow = slowIdx.length ? mean(slowIdx.map(k => arr[k])) : 0;
      return { name, s, slow, worst: this.worst.get(name) ?? 0, over: s.over(4) };
    }).sort((a, b) => b.s.mean - a.s.mean);
    for (const { name, s, slow, worst, over } of rows) {
      lines.push(`${name.padEnd(14)}${fmt(s.mean).padStart(7)}${fmt(s.p95).padStart(7)}${fmt(s.max).padStart(7)}${fmt(worst).padStart(8)}${fmt(slow).padStart(8)}${pct(over).padStart(7)}`);
    }
    lines.push(`* worst since reset; slow = mean in slow frames; >4ms = share of frames where it took over 4 ms`);
    lines.push('');
    lines.push(`worst hitches since reset (≥ ${HITCH} ms): ${this.hitches.length ? '' : 'none'}`);
    for (const x of this.hitches) {
      lines.push(`  at ${fmt(x.at, 1)} s: ${fmt(x.ms)} ms frame, cpu ${fmt(x.cpu)} · ${x.top.map(([k, v]) => `${k} ${fmt(v)}`).join(', ')}`);
    }
    return '```\n' + lines.join('\n') + '\n```';
  }
}

// When ?perf is off: every call does nothing.
export const NO_PROBE = {
  start(_now: number) {}, lap(_name: string) {}, end(_now: number) {}, gpuBegin() {}, gpuEnd() {},
};
export type Probe = Pick<PerfProbe, 'start' | 'lap' | 'end' | 'gpuBegin' | 'gpuEnd'>;

function mean(v: number[]) { return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; }

function stats(v: number[]) {
  const s = [...v].sort((a, b) => a - b), n = s.length;
  const at = (q: number) => n ? s[Math.min(n - 1, Math.floor(q * n))] : 0;
  return {
    n, mean: mean(v), p50: at(0.5), p95: at(0.95), p99: at(0.99), max: n ? s[n - 1] : 0,
    over: (t: number) => n ? v.filter(x => x > t).length / n : 0,
    between: (lo: number, hi: number) => n ? v.filter(x => x > lo && x <= hi).length / n : 0,
  };
}

const fmt = (x: number, d = 2) => Number.isFinite(x) ? x.toFixed(d) : '–';
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const mb = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MB`;
