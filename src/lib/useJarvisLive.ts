import { useCallback, useEffect, useRef, useState } from 'react';
import type { AssistantConfig, AssistantState, MemoryItem, PluginItem } from './types';

function downsampleFloat32(input: Float32Array, srcRate: number, dstRate: number): Float32Array {
  if (srcRate === dstRate || srcRate <= 0) return input;
  const ratio = srcRate / dstRate;
  const newLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(newLen);
  for (let i = 0; i < newLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(input.length - 1, i0 + 1);
    const frac = pos - i0;
    out[i] = input[i0] * (1 - frac) + input[i1] * frac;
  }
  return out;
}

function float32ToInt16Base64(input: Float32Array): string {
  const buf = new ArrayBuffer(input.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.byteLength; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function base64ToInt16(b64: string): Int16Array {
  const bin = atob(b64);
  const evenLen = bin.length - (bin.length % 2);
  const bytes = new Uint8Array(evenLen);
  for (let i = 0; i < evenLen; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

export interface LiveHookHandlers {
  onHudEvent: (ev: { type: string; data: Record<string, unknown> }) => void;
  onLog: (tag: 'you' | 'ai' | 'sys' | 'err', label: string, text: string) => void;
  onStreamAi?: (id: string, label: string, fullText: string) => void;
}

export function useJarvisLive(
  config: AssistantConfig,
  memories: MemoryItem[],
  plugins: PluginItem[],
  selectedMicId: string,
  selectedSpeakerId: string,
  handlers: LiveHookHandlers
) {
  const [liveConnected, setLiveConnected] = useState(false);
  const [muted, setMuted] = useState(!config.autoStartEnabled);
  const [speaking, setSpeaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [state, setState] = useState<AssistantState>('ONLINE');

  const audioLevelRef = useRef<number>(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const inCtxRef = useRef<AudioContext | null>(null);
  const outCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const camTimerRef = useRef<number | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const ttsControllersRef = useRef<Set<AbortController>>(new Set());
  const speechGenRef = useRef<number>(0);
  const ttsChainRef = useRef<Promise<void>>(Promise.resolve());
  const speakingRef = useRef<boolean>(false);
  speakingRef.current = speaking;
  const chatSessionIdRef = useRef<string>(
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `sess_${Date.now()}`
  );
  const speakingTimerRef = useRef<number | null>(null);
  const inputTranscriptBufRef = useRef<string>('');
  const outputTranscriptBufRef = useRef<string>('');
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const liveConnectedRef = useRef(liveConnected);
  liveConnectedRef.current = liveConnected;

  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const configRef = useRef(config);
  configRef.current = config;
  const memoriesRef = useRef(memories);
  memoriesRef.current = memories;
  const pluginsRef = useRef(plugins);
  pluginsRef.current = plugins;
  const selectedSpeakerIdRef = useRef(selectedSpeakerId);
  selectedSpeakerIdRef.current = selectedSpeakerId;

  const ensureOutputContext = useCallback((): AudioContext => {
    if (!outCtxRef.current || outCtxRef.current.state === 'closed') {
      try {
        outCtxRef.current = new AudioContext({ sampleRate: 24000 });
      } catch {
        outCtxRef.current = new AudioContext();
      }
      const sinkCtx = outCtxRef.current as unknown as { setSinkId?: (id: string) => Promise<void> };
      if (typeof sinkCtx.setSinkId === 'function' && selectedSpeakerIdRef.current) {
        sinkCtx.setSinkId(selectedSpeakerIdRef.current).catch(() => {});
      }
    }
    if (outCtxRef.current.state === 'suspended') {
      void outCtxRef.current.resume().catch(() => {});
    }
    return outCtxRef.current;
  }, []);

  const liveReadyWaitersRef = useRef<Array<{ resolve: () => void; reject: (err: Error) => void }>>([]);

  // Unlock Web Audio & warm up SpeechSynthesis voices on first user interaction
  useEffect(() => {
    const warmVoices = () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.getVoices();
        } catch {
          // ignore
        }
      }
    };
    warmVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', warmVoices);
    }
    const unlock = () => {
      if (outCtxRef.current && outCtxRef.current.state === 'suspended') {
        void outCtxRef.current.resume().catch(() => {});
      } else if (!outCtxRef.current) {
        ensureOutputContext();
      }
      warmVoices();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.removeEventListener?.('voiceschanged', warmVoices);
      }
    };
  }, [ensureOutputContext]);

  const stopPlayback = useCallback(() => {
    speechGenRef.current += 1;
    for (const ctrl of ttsControllersRef.current) {
      try {
        ctrl.abort();
      } catch {
        // ignore
      }
    }
    ttsControllersRef.current.clear();
    ttsChainRef.current = Promise.resolve();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    if (speakingTimerRef.current) {
      window.clearTimeout(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current.clear();
    if (outCtxRef.current) {
      nextPlayTimeRef.current = outCtxRef.current.currentTime;
    }
    audioLevelRef.current = 0;
    setSpeaking(false);
    speakingRef.current = false;
    setState(mutedRef.current ? 'MUTED' : liveConnectedRef.current ? 'LISTENING' : 'ONLINE');
  }, []);

  const schedulePcmPlayback = useCallback(
    (b64: string) => {
      if (!configRef.current.voiceEnabled) return;
      const ctx = ensureOutputContext();
      const pcm16 = base64ToInt16(b64);
      if (pcm16.length === 0) return;

      const float32 = new Float32Array(pcm16.length);
      let sumSq = 0;
      for (let i = 0; i < pcm16.length; i++) {
        const f = pcm16[i] / 32768;
        float32[i] = f;
        sumSq += f * f;
      }
      const rms = Math.sqrt(sumSq / pcm16.length);
      audioLevelRef.current = Math.max(audioLevelRef.current, Math.min(1, rms * 3.8));

      const audioBuf = ctx.createBuffer(1, float32.length, 24000);
      audioBuf.copyToChannel(float32, 0);

      const src = ctx.createBufferSource();
      src.buffer = audioBuf;
      src.connect(ctx.destination);

      const now = ctx.currentTime;
      if (nextPlayTimeRef.current < now) {
        nextPlayTimeRef.current = now + 0.004;
      }
      const startAt = nextPlayTimeRef.current;
      nextPlayTimeRef.current = startAt + audioBuf.duration;

      activeSourcesRef.current.add(src);
      setSpeaking(true);
      speakingRef.current = true;
      setState('SPEAKING');

      if (speakingTimerRef.current) window.clearTimeout(speakingTimerRef.current);
      const msLeft = Math.max(120, (nextPlayTimeRef.current - now) * 1000 + 180);
      speakingTimerRef.current = window.setTimeout(() => {
        if (activeSourcesRef.current.size === 0) {
          setSpeaking(false);
          speakingRef.current = false;
          setState(mutedRef.current ? 'MUTED' : liveConnectedRef.current ? 'LISTENING' : 'ONLINE');
        }
      }, msLeft);

      src.onended = () => {
        activeSourcesRef.current.delete(src);
        if (activeSourcesRef.current.size === 0 && ctx.currentTime >= nextPlayTimeRef.current - 0.05) {
          setSpeaking(false);
          speakingRef.current = false;
          setState(mutedRef.current ? 'MUTED' : liveConnectedRef.current ? 'LISTENING' : 'ONLINE');
        }
      };
      src.start(startAt);
    },
    [ensureOutputContext]
  );

  const speakBrowserFallback = useCallback((text: string, gen: number) => {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      !configRef.current.voiceEnabled ||
      speechGenRef.current !== gen
    ) {
      return;
    }
    const cleaned = text
      .replace(/```[\s\S]*?```/g, ' Code block displayed on screen. ')
      .replace(/[*_`#>|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return;
    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.resume();
      const utter = new SpeechSynthesisUtterance(cleaned);
      const voices = window.speechSynthesis.getVoices();
      const chosen = configRef.current.voiceName;
      const preferFemale = chosen === 'Zephyr' || chosen === 'Kore' || chosen === 'Aoede';
      const langPrefix = (navigator.language || 'en').slice(0, 2).toLowerCase();
      const match =
        voices.find((v) =>
          preferFemale
            ? /female|zira|samantha|victoria|karen|aria|jenny|susan|heera|google uk english female/i.test(v.name)
            : /male|david|daniel|mark|alex|ryan|guy|george|google uk english male/i.test(v.name)
        ) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ||
        voices[0];
      if (match) utter.voice = match;
      utter.rate = 1.08;
      utter.pitch = preferFemale ? 1.06 : chosen === 'Charon' ? 0.92 : 1.0;

      utter.onstart = () => {
        if (speechGenRef.current !== gen) return;
        setSpeaking(true);
        speakingRef.current = true;
        audioLevelRef.current = 0.55;
        setState('SPEAKING');
      };
      utter.onend = () => {
        audioLevelRef.current = 0;
        if (speechGenRef.current === gen) {
          setSpeaking(false);
          speakingRef.current = false;
          setState(mutedRef.current ? 'MUTED' : liveConnectedRef.current ? 'LISTENING' : 'ONLINE');
        }
      };
      utter.onerror = () => {
        audioLevelRef.current = 0;
        if (speechGenRef.current === gen) {
          setSpeaking(false);
          speakingRef.current = false;
          setState(mutedRef.current ? 'MUTED' : liveConnectedRef.current ? 'LISTENING' : 'ONLINE');
        }
      };
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore if speechSynthesis blocked
    }
  }, []);

  const consumeTtsSse = useCallback(
    async (res: Response, ctrl: AbortController, gen: number, fallbackText: string) => {
      if (!res.ok || !res.body || ctrl.signal.aborted || speechGenRef.current !== gen) {
        if (!ctrl.signal.aborted && speechGenRef.current === gen) {
          speakBrowserFallback(fallbackText, gen);
        }
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEvent = 'message';
      let receivedAudio = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done || ctrl.signal.aborted || speechGenRef.current !== gen) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trimEnd();
          if (!line) {
            currentEvent = 'message';
            continue;
          }
          if (line.startsWith('event:')) {
            currentEvent = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;
            try {
              const payload = JSON.parse(jsonStr);
              if (
                currentEvent === 'audio' &&
                payload.data &&
                !ctrl.signal.aborted &&
                speechGenRef.current === gen
              ) {
                receivedAudio = true;
                schedulePcmPlayback(payload.data);
              } else if (currentEvent === 'error' && payload.error) {
                if (!receivedAudio && !ctrl.signal.aborted && speechGenRef.current === gen) {
                  speakBrowserFallback(fallbackText, gen);
                  return;
                }
              }
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }
      }
      if (!receivedAudio && !ctrl.signal.aborted && speechGenRef.current === gen) {
        speakBrowserFallback(fallbackText, gen);
      }
    },
    [schedulePcmPlayback, speakBrowserFallback]
  );

  // Enqueue TTS segment with automatic zero-latency SpeechSynthesis fallback if TTS rate limit is hit
  const enqueueSpeechSegment = useCallback(
    (segment: string, gen: number) => {
      if (!configRef.current.voiceEnabled || speechGenRef.current !== gen) return;
      const trimmed = segment.trim();
      if (!trimmed) return;

      ensureOutputContext();
      const ctrl = new AbortController();
      ttsControllersRef.current.add(ctrl);

      const fetchPromise = fetch('/api/tts/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: trimmed,
          voiceName: configRef.current.voiceName,
        }),
        signal: ctrl.signal,
      });

      ttsChainRef.current = ttsChainRef.current
        .then(async () => {
          if (speechGenRef.current !== gen || ctrl.signal.aborted || !configRef.current.voiceEnabled) {
            return;
          }
          const res = await fetchPromise;
          await consumeTtsSse(res, ctrl, gen, trimmed);
        })
        .catch(() => {
          if (speechGenRef.current === gen && !ctrl.signal.aborted) {
            speakBrowserFallback(trimmed, gen);
          }
        })
        .finally(() => {
          ttsControllersRef.current.delete(ctrl);
        });
    },
    [consumeTtsSse, ensureOutputContext, speakBrowserFallback]
  );

  // Stream Gemini TTS speech for standalone text / audition
  const speakText = useCallback(
    async (text: string) => {
      if (!configRef.current.voiceEnabled) return;
      const trimmed = text.trim();
      if (!trimmed) return;
      stopPlayback();
      const gen = speechGenRef.current;
      enqueueSpeechSegment(trimmed, gen);
      await ttsChainRef.current;
    },
    [enqueueSpeechSegment, stopPlayback]
  );

  // Update speaker sinkId when browser supports setSinkId
  useEffect(() => {
    const ctx = outCtxRef.current as unknown as { setSinkId?: (id: string) => Promise<void> } | null;
    if (ctx && typeof ctx.setSinkId === 'function' && selectedSpeakerId) {
      ctx.setSinkId(selectedSpeakerId).catch(() => {});
    }
  }, [selectedSpeakerId]);

  const flushTranscripts = useCallback(() => {
    const inText = inputTranscriptBufRef.current.trim();
    if (inText) {
      inputTranscriptBufRef.current = '';
      handlersRef.current.onLog('you', configRef.current.userName || 'YOU', inText);
    }
    const outText = outputTranscriptBufRef.current.trim();
    if (outText) {
      outputTranscriptBufRef.current = '';
      handlersRef.current.onLog('ai', configRef.current.assistantName, outText);
    }
  }, []);

  // Open persistent HUD WebSocket to /ws/live
  const ensureWs = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      return wsRef.current;
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.CONNECTING) {
      return wsRef.current;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/live`);
    wsRef.current = ws;

    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === 'live_ready') {
          setLiveConnected(true);
          liveConnectedRef.current = true;
          setState(mutedRef.current ? 'MUTED' : 'LISTENING');
          const waiters = liveReadyWaitersRef.current.splice(0);
          for (const w of waiters) w.resolve();
          handlersRef.current.onLog('sys', 'SYSTEM', 'Gemini Live audio bridge active.');
        } else if (msg.type === 'live_closed') {
          setLiveConnected(false);
          liveConnectedRef.current = false;
          setSpeaking(false);
          setBusy(false);
          setState(mutedRef.current ? 'MUTED' : 'ONLINE');
          const waiters = liveReadyWaitersRef.current.splice(0);
          for (const w of waiters) w.reject(new Error(String(msg.reason || 'Live bridge closed')));
          if (msg.reason) {
            handlersRef.current.onLog('sys', 'LIVE LINK', String(msg.reason));
          }
        } else if (msg.type === 'live_error') {
          setLiveConnected(false);
          liveConnectedRef.current = false;
          setSpeaking(false);
          setBusy(false);
          setState(mutedRef.current ? 'MUTED' : 'ONLINE');
          const err = new Error(String(msg.error || 'Voice bridge error'));
          const waiters = liveReadyWaitersRef.current.splice(0);
          for (const w of waiters) w.reject(err);
          handlersRef.current.onLog('err', 'LIVE LINK', err.message);
        } else if (msg.type === 'audio' && msg.data) {
          setBusy(false);
          schedulePcmPlayback(msg.data);
        } else if (msg.type === 'input_transcript' && msg.text) {
          inputTranscriptBufRef.current += msg.text;
        } else if (msg.type === 'output_transcript' && msg.text) {
          if (inputTranscriptBufRef.current.trim()) {
            const said = inputTranscriptBufRef.current.trim();
            inputTranscriptBufRef.current = '';
            handlersRef.current.onLog('you', configRef.current.userName || 'YOU', said);
          }
          outputTranscriptBufRef.current += msg.text;
        } else if (msg.type === 'turn_complete') {
          setBusy(false);
          flushTranscripts();
          if (!speakingRef.current && activeSourcesRef.current.size === 0) {
            setState(mutedRef.current ? 'MUTED' : 'LISTENING');
          }
        } else if (msg.type === 'interaction_status') {
          if (msg.status === 'in_progress') {
            setBusy(true);
            if (!speakingRef.current) setState('THINKING');
          } else if (msg.status === 'idle') {
            setBusy(false);
            if (!speakingRef.current && activeSourcesRef.current.size === 0) {
              setState(mutedRef.current ? 'MUTED' : 'LISTENING');
            }
          }
        } else if (msg.type === 'interrupted') {
          setBusy(false);
          stopPlayback();
          flushTranscripts();
        } else if (msg.type === 'hud_event' && msg.event) {
          handlersRef.current.onHudEvent(msg.event);
        }
      } catch {
        // ignore malformed frames
      }
    };

    ws.onclose = () => {
      setLiveConnected(false);
      liveConnectedRef.current = false;
      setSpeaking(false);
      setBusy(false);
      const waiters = liveReadyWaitersRef.current.splice(0);
      for (const w of waiters) w.reject(new Error('Live WebSocket closed'));
    };
    return ws;
  }, [flushTranscripts, schedulePcmPlayback, stopPlayback]);

  useEffect(() => {
    const ws = ensureWs();
    return () => {
      try {
        ws.close();
      } catch {
        // ignore
      }
    };
  }, [ensureWs]);

  const startLiveSession = useCallback(
    async (withMic = true, forceReconnect = false) => {
      ensureOutputContext();
      const ws = ensureWs();
      const waitOpen = () =>
        new Promise<void>((resolve, reject) => {
          if (ws.readyState === WebSocket.OPEN) return resolve();
          const onOpen = () => {
            ws.removeEventListener('error', onErr);
            resolve();
          };
          const onErr = () => {
            ws.removeEventListener('open', onOpen);
            reject(new Error('WebSocket connection failed'));
          };
          ws.addEventListener('open', onOpen, { once: true });
          ws.addEventListener('error', onErr, { once: true });
        });
      await waitOpen();

      // Start mic capture at 16kHz (with automatic resampling if browser ignores 16kHz)
      if (withMic && !micStreamRef.current) {
        const audioConstraints: MediaTrackConstraints = selectedMicId
          ? {
              deviceId: { exact: selectedMicId },
              channelCount: 1,
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            }
          : {
              channelCount: 1,
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            };
        const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
        micStreamRef.current = stream;

        let ctx: AudioContext;
        try {
          ctx = new AudioContext({ sampleRate: 16000 });
        } catch {
          ctx = new AudioContext();
        }
        inCtxRef.current = ctx;
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        const source = ctx.createMediaStreamSource(stream);
        const proc = ctx.createScriptProcessor(512, 1, 1);
        const silentGain = ctx.createGain();
        silentGain.gain.value = 0;

        proc.onaudioprocess = (ev) => {
          if (mutedRef.current) return;
          const rawInput = ev.inputBuffer.getChannelData(0);
          const input =
            ctx.sampleRate !== 16000
              ? downsampleFloat32(rawInput, ctx.sampleRate, 16000)
              : rawInput;

          let sumSq = 0;
          for (let i = 0; i < input.length; i++) sumSq += input[i] * input[i];
          const rms = Math.sqrt(sumSq / input.length);
          audioLevelRef.current = Math.max(audioLevelRef.current, Math.min(1, rms * 4.2));

          if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(
              JSON.stringify({
                type: 'audio',
                data: float32ToInt16Base64(input),
              })
            );
          }
        };

        source.connect(proc);
        proc.connect(silentGain);
        silentGain.connect(ctx.destination);
      }

      if (!liveConnectedRef.current || forceReconnect) {
        liveConnectedRef.current = false;
        const waitReady = new Promise<void>((resolve, reject) => {
          const waiter = {
            resolve: () => {
              window.clearTimeout(timer);
              resolve();
            },
            reject: (err: Error) => {
              window.clearTimeout(timer);
              reject(err);
            },
          };
          const timer = window.setTimeout(() => {
            const idx = liveReadyWaitersRef.current.indexOf(waiter);
            if (idx >= 0) liveReadyWaitersRef.current.splice(idx, 1);
            reject(new Error('Gemini Live session timed out'));
          }, 7500);
          liveReadyWaitersRef.current.push(waiter);
        });

        ws.send(
          JSON.stringify({
            type: 'start_live',
            config: {
              assistantName: configRef.current.assistantName,
              userName: configRef.current.userName,
              voiceName: configRef.current.voiceName,
              thinkingLevel: configRef.current.thinkingLevel,
              memories: memoriesRef.current,
              enabledPlugins: pluginsRef.current.filter((p) => p.enabled).map((p) => p.name),
            },
          })
        );
        await waitReady;
      }
    },
    [ensureOutputContext, ensureWs, selectedMicId]
  );

  const stopMicCapture = useCallback(() => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (inCtxRef.current) {
      inCtxRef.current.close().catch(() => {});
      inCtxRef.current = null;
    }
  }, []);

  const setMicMuted = useCallback(
    async (nextMuted: boolean) => {
      ensureOutputContext();
      setMuted(nextMuted);
      mutedRef.current = nextMuted;
      if (nextMuted) {
        setState('MUTED');
        return;
      }
      setState('LISTENING');
      if (configRef.current.engineMode === 'live') {
        try {
          if (!liveConnectedRef.current || !micStreamRef.current) {
            await startLiveSession(true);
          }
        } catch (err) {
          setMuted(true);
          mutedRef.current = true;
          setState('MUTED');
          handlersRef.current.onLog(
            'err',
            'AUDIO',
            `${err instanceof Error ? err.message : 'Microphone unavailable'} — typed commands still speak via Gemini Voice.`
          );
        }
      }
    },
    [ensureOutputContext, startLiveSession]
  );

  // Sync context updates mid-session when memories, identity, or plugins change
  useEffect(() => {
    if (!liveConnected || wsRef.current?.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'context_update',
        config: {
          assistantName: config.assistantName,
          userName: config.userName,
          memories,
          enabledPlugins: plugins.filter((p) => p.enabled).map((p) => p.name),
        },
      })
    );
  }, [config.assistantName, config.userName, liveConnected, memories, plugins]);

  // Auto-start Live voice link on load if enabled
  const autoStartedRef = useRef(false);
  useEffect(() => {
    if (autoStartedRef.current) return;
    autoStartedRef.current = true;
    if (config.autoStartEnabled && config.engineMode === 'live') {
      void startLiveSession(true).catch(() => {
        setMuted(true);
        mutedRef.current = true;
        setState('MUTED');
      });
    }
  }, [config.autoStartEnabled, config.engineMode, startLiveSession]);

  // Clean up streams on unmount
  useEffect(() => {
    return () => {
      stopMicCapture();
      stopPlayback();
      if (camTimerRef.current) window.clearInterval(camTimerRef.current);
      if (camStreamRef.current) {
        camStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [stopMicCapture, stopPlayback]);

  // Camera Vision (1 FPS JPEG to Gemini Live)
  const toggleCamera = useCallback(async () => {
    ensureOutputContext();
    if (cameraOn) {
      setCameraOn(false);
      if (camTimerRef.current) {
        window.clearInterval(camTimerRef.current);
        camTimerRef.current = null;
      }
      if (camStreamRef.current) {
        camStreamRef.current.getTracks().forEach((t) => t.stop());
        camStreamRef.current = null;
      }
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 360 } });
      camStreamRef.current = stream;
      setCameraOn(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 60);

      const snapCanvas = document.createElement('canvas');
      snapCanvas.width = 640;
      snapCanvas.height = 360;
      const snapCtx = snapCanvas.getContext('2d');

      camTimerRef.current = window.setInterval(() => {
        const vid = videoRef.current;
        if (!vid || vid.readyState < 2 || !snapCtx) return;
        if (wsRef.current?.readyState === WebSocket.OPEN && liveConnectedRef.current) {
          snapCtx.drawImage(vid, 0, 0, 640, 360);
          const dataUrl = snapCanvas.toDataURL('image/jpeg', 0.7);
          const b64 = dataUrl.split(',')[1];
          if (b64) {
            wsRef.current.send(JSON.stringify({ type: 'video', data: b64 }));
          }
        }
      }, 1000);

      if (!liveConnectedRef.current && configRef.current.engineMode === 'live') {
        await startLiveSession(!mutedRef.current);
      }
    } catch (err) {
      handlersRef.current.onLog(
        'err',
        'VISION',
        err instanceof Error ? err.message : 'Camera permission unavailable'
      );
    }
  }, [cameraOn, ensureOutputContext, startLiveSession]);

  const sendTextCommand = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      ensureOutputContext();
      stopPlayback();
      const speechGen = speechGenRef.current;
      handlersRef.current.onLog('you', configRef.current.userName || 'YOU', trimmed);

      // If Gemini Live mode & voice reply enabled, auto-connect Live output bridge (no mic prompt needed) for native speech
      if (configRef.current.engineMode === 'live' && configRef.current.voiceEnabled) {
        try {
          if (!liveConnectedRef.current || wsRef.current?.readyState !== WebSocket.OPEN) {
            await startLiveSession(false);
          }
          if (wsRef.current?.readyState === WebSocket.OPEN && liveConnectedRef.current) {
            setBusy(true);
            setState('THINKING');
            wsRef.current.send(JSON.stringify({ type: 'text', text: trimmed }));
            return;
          }
        } catch {
          // Fall back to SSE + TTS pipeline if Live bridge couldn't connect
        }
      }

      // Stream via SSE (/api/chat/stream — Groq ultra-fast or Gemini minimal) and speak with minimal delay
      setBusy(true);
      setState('THINKING');
      const streamMsgId = `ai-stream-${Date.now()}`;
      let streamedText = '';
      let finalReply = '';
      let speechStarted = false;

      const triggerSpeechOnce = (replyText: string) => {
        if (speechStarted || !configRef.current.voiceEnabled) return;
        const clean = replyText.trim();
        if (!clean) return;
        speechStarted = true;
        enqueueSpeechSegment(clean, speechGen);
      };

      try {
        const res = await fetch('/api/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: trimmed,
            sessionId: chatSessionIdRef.current,
            assistantName: configRef.current.assistantName,
            userName: configRef.current.userName,
            memories: memoriesRef.current,
            enabledPlugins: pluginsRef.current.filter((p) => p.enabled).map((p) => p.name),
            thinkingLevel: configRef.current.thinkingLevel,
            engineMode: configRef.current.engineMode,
          }),
        });
        if (!res.ok || !res.body) {
          throw new Error(`Stream unavailable (${res.status})`);
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let currentEvent = 'message';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const rawLine of lines) {
            const line = rawLine.trimEnd();
            if (!line) {
              currentEvent = 'message';
              continue;
            }
            if (line.startsWith('event:')) {
              currentEvent = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              const jsonStr = line.slice(5).trim();
              if (!jsonStr) continue;
              try {
                const payload = JSON.parse(jsonStr);
                if (currentEvent === 'delta' && payload.text) {
                  streamedText += payload.text;
                  if (handlersRef.current.onStreamAi) {
                    handlersRef.current.onStreamAi(
                      streamMsgId,
                      configRef.current.assistantName,
                      streamedText
                    );
                  }
                } else if (currentEvent === 'hud_event' && payload.type) {
                  if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
                    handlersRef.current.onHudEvent(payload);
                  }
                } else if (currentEvent === 'done') {
                  if (payload.sessionId) chatSessionIdRef.current = payload.sessionId;
                  finalReply = String(payload.reply || streamedText || '');
                  if (!streamedText && finalReply) {
                    handlersRef.current.onLog('ai', configRef.current.assistantName, finalReply);
                  }
                  triggerSpeechOnce(finalReply);
                } else if (currentEvent === 'error') {
                  throw new Error(payload.error || 'Request error');
                }
              } catch (parseErr) {
                if (currentEvent === 'error') throw parseErr;
              }
            }
          }
        }
        if (finalReply || streamedText) {
          triggerSpeechOnce(finalReply || streamedText);
        }
      } catch (err) {
        handlersRef.current.onLog(
          'err',
          'SYSTEM',
          err instanceof Error ? err.message : 'Request failed'
        );
      } finally {
        setBusy(false);
        setState(
          speakingRef.current
            ? 'SPEAKING'
            : mutedRef.current
            ? 'MUTED'
            : liveConnectedRef.current
            ? 'LISTENING'
            : 'ONLINE'
        );
      }
    },
    [enqueueSpeechSegment, ensureOutputContext, startLiveSession, stopPlayback]
  );

  const interrupt = useCallback(() => {
    stopPlayback();
    if (wsRef.current?.readyState === WebSocket.OPEN && liveConnectedRef.current) {
      wsRef.current.send(JSON.stringify({ type: 'stop_live' }));
      setTimeout(() => {
        if (!mutedRef.current) void startLiveSession(true);
      }, 220);
    }
    setBusy(false);
    setState(mutedRef.current ? 'MUTED' : 'ONLINE');
    handlersRef.current.onLog('sys', 'SYSTEM', 'Interrupted.');
  }, [startLiveSession, stopPlayback]);

  // Hands-free SpeechRecognition when unmuted in Groq/HTTP mode + Wake Word when muted
  useEffect(() => {
    const groqMicActive = !muted && config.engineMode !== 'live';
    const wakeActive = config.wakeWordEnabled && muted;
    if (!groqMicActive && !wakeActive) return;

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: ((ev: {
          resultIndex?: number;
          results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
        }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: ((ev: {
          resultIndex?: number;
          results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
        }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = navigator.language || 'en-US';
    const wakeName = config.assistantName.replace(/\./g, '').toLowerCase();
    let stopped = false;

    rec.onresult = (ev) => {
      if (wakeActive) {
        for (let i = 0; i < ev.results.length; i++) {
          const txt = (ev.results[i][0]?.transcript || '').toLowerCase().replace(/\./g, '');
          if (txt.includes('jarvis') || (wakeName && txt.includes(wakeName))) {
            void setMicMuted(false);
            break;
          }
        }
        return;
      }
      if (groqMicActive && !speakingRef.current) {
        const startIdx = ev.resultIndex ?? 0;
        for (let i = startIdx; i < ev.results.length; i++) {
          const resItem = ev.results[i];
          if (resItem?.isFinal) {
            const spoken = (resItem[0]?.transcript || '').trim();
            if (spoken) {
              void sendTextCommand(spoken);
            }
          }
        }
      }
    };
    rec.onerror = () => {};
    rec.onend = () => {
      if (!stopped && groqMicActive) {
        try {
          rec.start();
        } catch {
          // ignore restart errors
        }
      }
    };
    try {
      rec.start();
    } catch {
      // ignore if browser blocks background SR
    }
    return () => {
      stopped = true;
      try {
        rec.stop();
      } catch {
        // ignore
      }
    };
  }, [config.assistantName, config.engineMode, config.wakeWordEnabled, muted, sendTextCommand, setMicMuted]);

  return {
    liveConnected,
    muted,
    speaking,
    busy,
    cameraOn,
    state,
    audioLevelRef,
    videoRef,
    setMicMuted,
    toggleCamera,
    sendTextCommand,
    speakText,
    stopPlayback,
    interrupt,
    restartLiveIfActive: () => {
      if (liveConnectedRef.current) void startLiveSession(!mutedRef.current, true);
    },
  };
}
