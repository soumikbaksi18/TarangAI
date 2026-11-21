/**
 * Live voice for the counter: streams the mic to the backend as 16 kHz mono PCM16 while the customer talks.
 * The backend relays it to Sarvam's realtime speech-to-text, sends back live captions, ends the turn when
 * Sarvam's voice detection hears them stop, then streams the agent's turn events over the same socket.
 *
 * Shaped like `Recorder` (cancel(), heardSpeech, a no-speech timeout) so the counter's hands-free loop can
 * use either one.
 */
import { API_URL } from "./api";
import type { TurnEvent } from "./types";

const RATE = 16000;
const CHUNK = 1600; // 100 ms of audio per frame

/** Messages the listen socket sends besides the normal turn events. */
type LiveMessage =
  | { type: "partial"; text: string }
  | { type: "speech_start" }
  | { type: "speech_end" }
  | { type: "heard" }
  | { type: "turn_end" }
  | TurnEvent;

export interface LiveVoiceHandlers {
  onLevel?: (level: number) => void; // 0..1, for the orb
  onPartial?: (text: string) => void; // live caption while they talk
  onHeard?: () => void; // the utterance is final; mic is off, the agent is working
  onNoSpeech?: () => void; // nobody started talking within noSpeechMs
  onEvent: (ev: TurnEvent) => void; // the same events as POST /turn
  /** socket closed. failed = the live connection never worked (fall back to uploads) */
  onEnd: (result: { ok: boolean; heard: boolean; failed: boolean }) => void;
  noSpeechMs?: number;
}

// Copies each mic frame to the main thread (tiny AudioWorklet, loaded from a Blob URL).
const TAP = `class Tap extends AudioWorkletProcessor {
  process(inputs) { const ch = inputs[0] && inputs[0][0]; if (ch) this.port.postMessage(ch.slice(0)); return true; }
}
registerProcessor("tarang-tap", Tap);`;

export class LiveVoice {
  /** Sarvam's voice detection heard the customer start talking. */
  heardSpeech = false;
  private ws?: WebSocket;
  private stream?: MediaStream;
  private ctx?: AudioContext;
  private node?: AudioWorkletNode;
  private pending: ArrayBuffer[] = []; // audio captured before the socket opened
  private out = new Int16Array(CHUNK);
  private fill = 0;
  private pos = 0; // resampling phase
  private acc = 0;
  private accN = 0;
  private micOn = false;
  private heard = false;
  private opened = false;
  private finished = false;
  private maxTimer?: ReturnType<typeof setTimeout>;
  private idleTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private sessionId: string,
    private h: LiveVoiceHandlers,
  ) {}

  static supported() {
    return typeof window !== "undefined" && "AudioWorkletNode" in window && !!navigator.mediaDevices?.getUserMedia;
  }

  async start() {
    // Open the socket first: the backend connects to Sarvam while the mic warms up, and audio captured in
    // the meantime is queued, so nothing said at the very start is lost.
    const ws = new WebSocket(`${API_URL.replace(/^http/, "ws")}/sessions/${this.sessionId}/listen`);
    ws.binaryType = "arraybuffer";
    this.ws = ws;
    ws.onopen = () => {
      this.opened = true;
      for (const buf of this.pending) ws.send(buf);
      this.pending = [];
    };
    ws.onmessage = (e) => this.onMessage(JSON.parse(String(e.data)) as LiveMessage);
    ws.onclose = () => this.finish(false, !this.opened);
    ws.onerror = () => this.finish(false, !this.opened);

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
      this.ctx = new AudioContext();
      const url = URL.createObjectURL(new Blob([TAP], { type: "application/javascript" }));
      try {
        await this.ctx.audioWorklet.addModule(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      const src = this.ctx.createMediaStreamSource(this.stream);
      this.node = new AudioWorkletNode(this.ctx, "tarang-tap");
      this.node.port.onmessage = (e) => this.onFrame(e.data as Float32Array);
      src.connect(this.node);
    } catch (e) {
      this.cancel();
      throw e;
    }
    this.micOn = true;
    this.maxTimer = setTimeout(() => this.stop(), 25000); // never listen forever
    if (this.h.noSpeechMs) {
      this.idleTimer = setTimeout(() => {
        if (!this.heardSpeech) this.h.onNoSpeech?.();
      }, this.h.noSpeechMs);
    }
  }

  /** The customer tapped stop: ask the server to finalise what it has (the turn still comes back). */
  stop() {
    this.clearTimers();
    if (this.ws?.readyState === WebSocket.OPEN && this.heardSpeech) this.ws.send(JSON.stringify({ type: "stop" }));
    else this.cancel();
  }

  /** Drop everything, no turn. */
  cancel() {
    this.clearTimers();
    this.releaseMic();
    if (this.ws && this.ws.readyState <= WebSocket.OPEN) this.ws.close();
    this.finish(false);
  }

  private clearTimers() {
    clearTimeout(this.maxTimer);
    clearTimeout(this.idleTimer);
  }

  private onMessage(m: LiveMessage) {
    switch (m.type) {
      case "partial":
        this.h.onPartial?.(m.text);
        break;
      case "speech_start":
        this.heardSpeech = true;
        clearTimeout(this.idleTimer);
        break;
      case "speech_end":
        break;
      case "heard":
        this.heard = true;
        this.clearTimers();
        this.releaseMic(); // never record the reply coming out of the speaker
        this.h.onHeard?.();
        break;
      case "turn_end":
        this.finish(true);
        this.ws?.close();
        break;
      default:
        this.h.onEvent(m);
    }
  }

  /** Mic rate → 16 kHz (box average), Float32 → PCM16, sent as 100 ms frames. */
  private onFrame(frame: Float32Array) {
    if (!this.micOn || !this.ctx) return;
    let sum = 0;
    for (const v of frame) sum += v * v;
    this.h.onLevel?.(Math.min(1, Math.sqrt(sum / frame.length) * 9));

    const step = this.ctx.sampleRate / RATE;
    for (const v of frame) {
      this.acc += v;
      this.accN++;
      this.pos += 1;
      if (this.pos >= step) {
        this.pos -= step;
        const s = Math.max(-1, Math.min(1, this.acc / this.accN));
        this.out[this.fill++] = s < 0 ? s * 0x8000 : s * 0x7fff;
        this.acc = 0;
        this.accN = 0;
        if (this.fill === CHUNK) {
          const buf = this.out.slice().buffer;
          this.fill = 0;
          if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(buf);
          else this.pending.push(buf);
        }
      }
    }
  }

  private releaseMic() {
    if (!this.micOn && !this.stream && !this.ctx) return;
    this.micOn = false;
    this.h.onLevel?.(0);
    this.node?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close().catch(() => {});
    this.stream = undefined;
    this.ctx = undefined;
  }

  private finish(ok: boolean, failed = false) {
    if (this.finished) return;
    this.finished = true;
    this.clearTimers();
    this.releaseMic();
    this.h.onEnd({ ok, heard: this.heard, failed });
  }
}
