const TARGET_CAPTURE_RATE = 16000;
const PLAYBACK_SAMPLE_RATE = 24000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function downsampleFloat32ToPcm16Base64(
  input: Float32Array,
  inputSampleRate: number,
  targetRate: number = TARGET_CAPTURE_RATE
): { base64: string; rms: number } {
  let sumSq = 0;
  for (let i = 0; i < input.length; i += 1) {
    const s = input[i] ?? 0;
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / Math.max(1, input.length));

  const ratio = inputSampleRate / targetRate;
  const outLength = Math.max(1, Math.floor(input.length / ratio));
  const pcm = new Int16Array(outLength);

  for (let i = 0; i < outLength; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let acc = 0;
    let count = 0;
    for (let j = start; j < end; j += 1) {
      acc += input[j] ?? 0;
      count += 1;
    }
    const sample = Math.max(-1, Math.min(1, count > 0 ? acc / count : (input[start] ?? 0)));
    pcm[i] = sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff);
  }

  return {
    base64: bytesToBase64(new Uint8Array(pcm.buffer)),
    rms,
  };
}

export function decodePcm16Base64ToFloat32(base64: string): Float32Array {
  const bytes = base64ToBytes(base64);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const samples = Math.floor(bytes.byteLength / 2);
  const output = new Float32Array(samples);
  for (let i = 0; i < samples; i += 1) {
    output[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return output;
}

function formatMicError(err: unknown): Error {
  const raw = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  if (/NotAllowedError|Permission denied|PermissionDismissed/i.test(raw)) {
    return new Error(
      "เบราว์เซอร์บล็อกสิทธิ์ไมโครโฟน (Permission denied) หากเปิดจากใน LINE ให้กดปุ่ม 'เปิดใน Chrome / Safari' ด้านล่าง หรือเปิดสิทธิ์ไมค์ในการตั้งค่าแอปค่ะ"
    );
  }
  if (/NotFoundError|DevicesNotFound/i.test(raw)) {
    return new Error("ไม่พบไมโครโฟนบนอุปกรณ์นี้ กรุณาตรวจสอบไมค์แล้วลองใหม่ค่ะ");
  }
  return err instanceof Error ? err : new Error("ไม่สามารถเปิดไมโครโฟนได้");
}

export class LivePcmAudioController {
  private captureCtx: AudioContext | null = null;
  private playbackCtx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private silentGainNode: GainNode | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private nextPlayTime = 0;
  private muted = false;

  async startMic(onChunk: (base64Pcm16: string, rms: number) => void): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        "เบราว์เซอร์นี้ไม่รองรับไมโครโฟน กรุณากดเปิดผ่าน Chrome หรือ Safari ค่ะ"
      );
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      throw formatMicError(err);
    }

    const AudioCtx = window.AudioContext;
    this.captureCtx = new AudioCtx();
    await this.captureCtx.resume();

    this.playbackCtx = new AudioCtx({ sampleRate: PLAYBACK_SAMPLE_RATE });
    await this.playbackCtx.resume();

    // Retain all audio graph nodes on the instance to prevent Chromium GC mid-call
    this.sourceNode = this.captureCtx.createMediaStreamSource(this.stream);
    this.processor = this.captureCtx.createScriptProcessor(4096, 1, 1);
    this.silentGainNode = this.captureCtx.createGain();
    this.silentGainNode.gain.value = 0;

    const rate = this.captureCtx.sampleRate;
    this.processor.onaudioprocess = (ev) => {
      if (this.muted) return;
      const channelData = ev.inputBuffer.getChannelData(0);
      const { base64, rms } = downsampleFloat32ToPcm16Base64(channelData, rate);
      onChunk(base64, rms);
    };

    this.sourceNode.connect(this.processor);
    this.processor.connect(this.silentGainNode);
    this.silentGainNode.connect(this.captureCtx.destination);
  }

  playPcm24kBase64(
    base64: string,
    onSpeakingChange?: (speaking: boolean) => void
  ): void {
    if (!this.playbackCtx) return;
    if (this.playbackCtx.state === "suspended") {
      void this.playbackCtx.resume();
    }

    const float32 = decodePcm16Base64ToFloat32(base64);
    if (float32.length === 0) return;

    const buffer = this.playbackCtx.createBuffer(1, float32.length, PLAYBACK_SAMPLE_RATE);
    buffer.copyToChannel(new Float32Array(float32), 0);

    const src = this.playbackCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.playbackCtx.destination);

    const startAt = Math.max(this.playbackCtx.currentTime + 0.02, this.nextPlayTime);
    this.nextPlayTime = startAt + buffer.duration;
    this.activeSources.add(src);
    onSpeakingChange?.(true);

    src.onended = () => {
      this.activeSources.delete(src);
      if (this.activeSources.size === 0) {
        onSpeakingChange?.(false);
      }
    };
    src.start(startAt);
  }

  getQueuedPlaybackMs(): number {
    if (!this.playbackCtx) return 0;
    return Math.max(0, Math.round((this.nextPlayTime - this.playbackCtx.currentTime) * 1000));
  }

  interruptPlayback(onSpeakingChange?: (speaking: boolean) => void): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    this.activeSources.clear();
    if (this.playbackCtx) {
      this.nextPlayTime = this.playbackCtx.currentTime;
    }
    onSpeakingChange?.(false);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  stopAll(): void {
    this.interruptPlayback();
    this.sourceNode?.disconnect();
    this.sourceNode = null;
    if (this.processor) {
      this.processor.disconnect();
      this.processor.onaudioprocess = null;
      this.processor = null;
    }
    this.silentGainNode?.disconnect();
    this.silentGainNode = null;
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    if (this.captureCtx) {
      void this.captureCtx.close();
      this.captureCtx = null;
    }
    if (this.playbackCtx) {
      void this.playbackCtx.close();
      this.playbackCtx = null;
    }
  }
}
