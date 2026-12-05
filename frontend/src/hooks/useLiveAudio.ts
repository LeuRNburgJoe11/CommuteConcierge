import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientControlEvent, ServerEvent } from "../types/events";

const TARGET_INPUT_SAMPLE_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;

/**
 * Inline AudioWorkletProcessor that downsamples mic input to 16kHz mono PCM16
 * and posts Int16Array buffers + RMS volume back to the main thread.
 */
const WORKLET_PROCESSOR_CODE = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buffer = [];
    this._targetRate = ${TARGET_INPUT_SAMPLE_RATE};
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) {
      return true;
    }

    const channel = input[0];
    const ratio = sampleRate / this._targetRate;
    let sumSq = 0;

    for (let i = 0; i < channel.length; i++) {
      sumSq += channel[i] * channel[i];
    }
    const rms = Math.sqrt(sumSq / channel.length);

    if (ratio <= 1) {
      for (let i = 0; i < channel.length; i++) {
        const s = Math.max(-1, Math.min(1, channel[i]));
        this._buffer.push(s < 0 ? s * 0x8000 : s * 0x7fff);
      }
    } else {
      for (let pos = 0; pos < channel.length; pos += ratio) {
        const idx = Math.floor(pos);
        const s = Math.max(-1, Math.min(1, channel[idx]));
        this._buffer.push(s < 0 ? s * 0x8000 : s * 0x7fff);
      }
    }

    // Flush ~100ms chunks (1600 samples at 16kHz)
    if (this._buffer.length >= 1600) {
      const pcm16 = new Int16Array(this._buffer.splice(0, this._buffer.length));
      this.port.postMessage({ pcm16: pcm16.buffer, rms }, [pcm16.buffer]);
    }
    return true;
  }
}
registerProcessor("pcm-capture-processor", PcmCaptureProcessor);
`;

function resolveWebSocketUrl(): string {
  const configured = import.meta.env.VITE_WS_URL as string | undefined;
  if (configured) return configured;
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws/live`;
}

export interface UseLiveAudioOptions {
  onServerEvent?: (event: ServerEvent) => void;
}

export interface UseLiveAudioReturn {
  isConnected: boolean;
  isConnecting: boolean;
  isMicOn: boolean;
  isSpeaking: boolean;
  isUserSpeaking: boolean;
  volumeLevel: number;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  toggleMic: () => Promise<void>;
  sendControl: (event: ClientControlEvent) => void;
}

export function useLiveAudio(
  options: UseLiveAudioOptions = {}
): UseLiveAudioReturn {
  const { onServerEvent } = options;
  const onServerEventRef = useRef(onServerEvent);
  onServerEventRef.current = onServerEvent;

  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isMicOn, setIsMicOn] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [volumeLevel, setVolumeLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const isMicOnRef = useRef(false);
  const isSpeakingRef = useRef(false);

  // Capture refs
  const captureCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const workletUrlRef = useRef<string | null>(null);

  // Playback refs
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const clearPlaybackQueue = useCallback(() => {
    for (const source of activeSourcesRef.current) {
      try {
        source.stop();
        source.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    activeSourcesRef.current.clear();
    nextPlayTimeRef.current = 0;
    isSpeakingRef.current = false;
    setIsSpeaking(false);
  }, []);

  const ensurePlaybackContext = useCallback(async (): Promise<AudioContext> => {
    if (!playbackCtxRef.current || playbackCtxRef.current.state === "closed") {
      playbackCtxRef.current = new AudioContext({
        sampleRate: OUTPUT_SAMPLE_RATE,
      });
    }
    if (playbackCtxRef.current.state === "suspended") {
      await playbackCtxRef.current.resume();
    }
    return playbackCtxRef.current;
  }, []);

  const enqueuePcm24kAudio = useCallback(
    async (arrayBuffer: ArrayBuffer) => {
      if (arrayBuffer.byteLength < 2) return;
      const ctx = await ensurePlaybackContext();

      const int16 = new Int16Array(arrayBuffer);
      const float32 = new Float32Array(int16.length);
      for (let i = 0; i < int16.length; i++) {
        float32[i] = int16[i] / 32768;
      }

      const audioBuffer = ctx.createBuffer(
        1,
        float32.length,
        OUTPUT_SAMPLE_RATE
      );
      audioBuffer.getChannelData(0).set(float32);

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);

      const now = ctx.currentTime;
      const startTime = Math.max(now + 0.015, nextPlayTimeRef.current);
      nextPlayTimeRef.current = startTime + audioBuffer.duration;

      activeSourcesRef.current.add(source);
      isSpeakingRef.current = true;
      setIsSpeaking(true);

      source.onended = () => {
        activeSourcesRef.current.delete(source);
        if (activeSourcesRef.current.size === 0) {
          isSpeakingRef.current = false;
          setIsSpeaking(false);
        }
      };

      source.start(startTime);
    },
    [ensurePlaybackContext]
  );

  const stopMicCapture = useCallback(() => {
    isMicOnRef.current = false;
    setIsMicOn(false);
    setIsUserSpeaking(false);
    setVolumeLevel(0);

    if (workletNodeRef.current) {
      workletNodeRef.current.port.onmessage = null;
      workletNodeRef.current.disconnect();
      workletNodeRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (captureCtxRef.current && captureCtxRef.current.state !== "closed") {
      void captureCtxRef.current.close();
      captureCtxRef.current = null;
    }
    if (workletUrlRef.current) {
      URL.revokeObjectURL(workletUrlRef.current);
      workletUrlRef.current = null;
    }
  }, []);

  const startMicCapture = useCallback(async () => {
    if (isMicOnRef.current) return;

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    mediaStreamRef.current = stream;

    const audioCtx = new AudioContext();
    captureCtxRef.current = audioCtx;
    if (audioCtx.state === "suspended") {
      await audioCtx.resume();
    }

    const blob = new Blob([WORKLET_PROCESSOR_CODE], {
      type: "application/javascript",
    });
    const workletUrl = URL.createObjectURL(blob);
    workletUrlRef.current = workletUrl;

    await audioCtx.audioWorklet.addModule(workletUrl);

    const source = audioCtx.createMediaStreamSource(stream);
    const workletNode = new AudioWorkletNode(audioCtx, "pcm-capture-processor");
    workletNodeRef.current = workletNode;

    workletNode.port.onmessage = (evt: MessageEvent<{ pcm16: ArrayBuffer; rms: number }>) => {
      const { pcm16, rms } = evt.data;
      const normalized = Math.min(1, rms * 6);
      setVolumeLevel(normalized);
      const speechThreshold = isSpeakingRef.current ? 0.04 : 0.016;
      setIsUserSpeaking(rms > speechThreshold);

      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN && isMicOnRef.current) {
        // Soft echo gate while Gemini is speaking so laptop speaker bleed
        // does not cause repeated self-interruption loops.
        if (isSpeakingRef.current && rms < 0.032) {
          const silent = new ArrayBuffer(pcm16.byteLength);
          ws.send(silent);
        } else {
          ws.send(pcm16);
        }
      }
    };

    source.connect(workletNode);
    // Connect to destination through a muted gain node so Chrome keeps processing
    const silentGain = audioCtx.createGain();
    silentGain.gain.value = 0;
    workletNode.connect(silentGain);
    silentGain.connect(audioCtx.destination);

    isMicOnRef.current = true;
    setIsMicOn(true);
  }, []);

  const disconnect = useCallback(() => {
    stopMicCapture();
    clearPlaybackQueue();

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore close error
      }
      wsRef.current = null;
    }
    if (playbackCtxRef.current && playbackCtxRef.current.state !== "closed") {
      void playbackCtxRef.current.close();
      playbackCtxRef.current = null;
    }

    setIsConnected(false);
    setIsConnecting(false);
  }, [clearPlaybackQueue, stopMicCapture]);

  const sendControl = useCallback((event: ClientControlEvent) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
    }
  }, []);

  const connect = useCallback(async () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;

    setError(null);
    setIsConnecting(true);
    await ensurePlaybackContext();

    const ws = new WebSocket(resolveWebSocketUrl());
    ws.binaryType = "arraybuffer";
    wsRef.current = ws;

    ws.onopen = async () => {
      setIsConnected(true);
      setIsConnecting(false);
      try {
        await startMicCapture();
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Microphone permission denied.";
        setError(msg);
      }
    };

    ws.onmessage = (event: MessageEvent) => {
      if (event.data instanceof ArrayBuffer) {
        void enqueuePcm24kAudio(event.data);
        return;
      }

      if (typeof event.data === "string") {
        try {
          const parsed = JSON.parse(event.data) as ServerEvent;
          if (parsed.type === "clear_audio") {
            clearPlaybackQueue();
          } else if (parsed.type === "error") {
            setError(parsed.message);
          }
          onServerEventRef.current?.(parsed);
        } catch {
          // Ignore malformed JSON frames
        }
      }
    };

    ws.onerror = () => {
      setError("WebSocket connection error.");
      setIsConnecting(false);
    };

    ws.onclose = () => {
      stopMicCapture();
      clearPlaybackQueue();
      wsRef.current = null;
      setIsConnected(false);
      setIsConnecting(false);
    };
  }, [
    clearPlaybackQueue,
    enqueuePcm24kAudio,
    ensurePlaybackContext,
    startMicCapture,
    stopMicCapture,
  ]);

  const toggleMic = useCallback(async () => {
    if (!isConnected) {
      await connect();
      return;
    }

    if (isMicOnRef.current) {
      stopMicCapture();
      sendControl({ type: "audio_stream_end" });
    } else {
      try {
        await startMicCapture();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to start microphone."
        );
      }
    }
  }, [connect, isConnected, sendControl, startMicCapture, stopMicCapture]);

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    isConnected,
    isConnecting,
    isMicOn,
    isSpeaking,
    isUserSpeaking,
    volumeLevel,
    error,
    connect,
    disconnect,
    toggleMic,
    sendControl,
  };
}
