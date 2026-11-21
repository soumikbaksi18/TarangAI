/**
 * Browser audio helpers: a push-to-talk recorder that hands back 16 kHz mono WAV
 * (what Sarvam's speech-to-text likes best), stops itself after a pause, and a
 * playback queue so replies never talk over each other.
 */

const TARGET_RATE = 16000;

export interface RecorderOptions {
  onLevel?: (level: number) => void; // 0..1
  onAutoStop?: () => void; // fired after the speaker pauses
  onNoSpeech?: () => void; // fired if nobody starts speaking within noSpeechMs
  silenceMs?: number;
  noSpeechMs?: number;
  maxMs?: number;
}

export class Recorder {
  private stream?: MediaStream;
  private ctx?: AudioContext;
  private recorder?: MediaRecorder;
  private chunks: Blob[] = [];
  private raf = 0;
  private timer?: ReturnType<typeof setTimeout>;
  /** True once the customer has started talking in this recording. */
  heardSpeech = false;

  constructor(private opts: RecorderOptions = {}) {}

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
    });
    this.ctx = new AudioContext();
    const source = this.ctx.createMediaStreamSource(this.stream);
    const analyser = this.ctx.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);

    this.chunks = [];
    this.recorder = new MediaRecorder(this.stream);
    this.recorder.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.recorder.start(250);

    const buf = new Float32Array(analyser.fftSize);
    const silenceMs = this.opts.silenceMs ?? 1500;
    const startedAt = performance.now();
    this.heardSpeech = false;
    let lastLoud = performance.now();
    const tick = () => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      const rms = Math.sqrt(sum / buf.length);
      const level = Math.min(1, rms * 9);
      this.opts.onLevel?.(level);
      const now = performance.now();
      if (level > 0.09) {
        lastLoud = now;
        if (now - startedAt > 250) this.heardSpeech = true;
      }
      if (this.heardSpeech && now - lastLoud > silenceMs) {
        this.opts.onAutoStop?.();
        return;
      }
      if (!this.heardSpeech && this.opts.noSpeechMs && now - startedAt > this.opts.noSpeechMs) {
        this.opts.onNoSpeech?.();
        return;
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
    this.timer = setTimeout(() => this.opts.onAutoStop?.(), this.opts.maxMs ?? 25000);
  }

  /** Stops and returns a 16 kHz mono WAV blob (or null if nothing was captured). */
  async stop(): Promise<Blob | null> {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.timer);
    this.opts.onLevel?.(0);
    const rec = this.recorder;
    if (!rec) return null;
    const done = new Promise<void>((resolve) => (rec.onstop = () => resolve()));
    if (rec.state !== "inactive") rec.stop();
    await done;
    this.stream?.getTracks().forEach((t) => t.stop());
    const raw = new Blob(this.chunks, { type: rec.mimeType || "audio/webm" });
    this.recorder = undefined;
    try {
      if (!raw.size || !this.ctx) return null;
      const decoded = await this.ctx.decodeAudioData(await raw.arrayBuffer());
      if (decoded.duration < 0.3) return null;
      return encodeWav(await resample(decoded));
    } finally {
      await this.ctx?.close().catch(() => {});
      this.ctx = undefined;
    }
  }

  cancel() {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.timer);
    if (this.recorder?.state !== "inactive") this.recorder?.stop();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close().catch(() => {});
    this.recorder = undefined;
  }
}

async function resample(buffer: AudioBuffer): Promise<Float32Array> {
  const length = Math.ceil(buffer.duration * TARGET_RATE);
  const offline = new OfflineAudioContext(1, length, TARGET_RATE);
  const src = offline.createBufferSource();
  src.buffer = buffer;
  src.connect(offline.destination);
  src.start();
  const rendered = await offline.startRendering();
  return rendered.getChannelData(0);
}

function encodeWav(samples: Float32Array): Blob {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const write = (o: number, s: string) =>
    [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  write(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, TARGET_RATE, true);
  view.setUint32(28, TARGET_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, samples.length * 2, true);
  let o = 44;
  for (const s of samples) {
    const v = Math.max(-1, Math.min(1, s));
    view.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true);
    o += 2;
  }
  return new Blob([view], { type: "audio/wav" });
}

/** Sequential audio playback with a "speaking" signal for the orb. */
export class AudioQueue {
  private queue: { key: string; url: string }[] = [];
  private seen = new Set<string>();
  private el: HTMLAudioElement | null = null;
  private playing = false;
  muted = false;

  constructor(private onSpeaking?: (speaking: boolean) => void) {}

  /** Call inside a click handler so later autoplay is allowed. */
  unlock() {
    if (!this.el && typeof Audio !== "undefined") this.el = new Audio();
    if (!this.el) return;
    this.el.src =
      "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
    this.el.play().catch(() => {});
  }

  markSeen(key: string) {
    this.seen.add(key);
  }

  enqueue(key: string, url: string) {
    if (this.seen.has(key)) return;
    this.seen.add(key);
    if (this.muted) return;
    this.queue.push({ key, url });
    if (!this.playing) void this.next();
  }

  stop() {
    this.queue = [];
    this.el?.pause();
    this.playing = false;
    this.onSpeaking?.(false);
  }

  private async next() {
    const item = this.queue.shift();
    if (!item) {
      this.playing = false;
      this.onSpeaking?.(false);
      return;
    }
    if (!this.el) this.el = new Audio();
    this.playing = true;
    this.onSpeaking?.(true);
    this.el.src = item.url;
    await new Promise<void>((resolve) => {
      const el = this.el!;
      el.onended = () => resolve();
      el.onerror = () => resolve();
      el.play().catch(() => resolve());
    });
    void this.next();
  }
}
