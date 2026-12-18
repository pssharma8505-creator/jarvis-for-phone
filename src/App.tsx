import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CenterContentPanel,
  CenterQuizPanel,
  ConfirmBanner,
  ControlsDrawer,
  SetupDrawer,
} from './components/CenterSubPanels';
import { Dock, type MobileHudTab } from './components/Dock';
import { HeaderBar } from './components/HeaderBar';
import { HudBackgroundCanvas, HudCenterCanvas } from './components/HudStage';
import { LeftModules } from './components/LeftModules';
import { RightModules } from './components/RightModules';

const LockScreen = lazy(() => import('./components/LockScreen').then((m) => ({ default: m.LockScreen })));
const AppearanceOverlay = lazy(() => import('./components/Overlays').then((m) => ({ default: m.AppearanceOverlay })));
const AudioDeviceOverlay = lazy(() => import('./components/Overlays').then((m) => ({ default: m.AudioDeviceOverlay })));
const CustomizeOverlay = lazy(() => import('./components/Overlays').then((m) => ({ default: m.CustomizeOverlay })));
const MemoryOverlay = lazy(() => import('./components/Overlays').then((m) => ({ default: m.MemoryOverlay })));
const PinOverlay = lazy(() => import('./components/Overlays').then((m) => ({ default: m.PinOverlay })));
const PluginSettingsOverlay = lazy(() => import('./components/Overlays').then((m) => ({ default: m.PluginSettingsOverlay })));
const PluginsOverlay = lazy(() => import('./components/Overlays').then((m) => ({ default: m.PluginsOverlay })));
const ProvidersOverlay = lazy(() => import('./components/Overlays').then((m) => ({ default: m.ProvidersOverlay })));
const RemoteOverlay = lazy(() => import('./components/Overlays').then((m) => ({ default: m.RemoteOverlay })));
const VoiceOverlay = lazy(() => import('./components/Overlays').then((m) => ({ default: m.VoiceOverlay })));
import {
  AVAILABLE_VOICES,
  DEFAULT_UI_COLOR,
  DEFAULT_VOICE,
  UI_LOOK_DEFAULTS,
  derivePalette,
  syncCssPalette,
} from './lib/theme';
import { OfflineIndicator } from './lib/usePWA';
import type {
  ActiveOverlay,
  AssistantConfig,
  BackgroundTask,
  ConfirmPromptData,
  ContentPanelData,
  HudStyle,
  LogEntry,
  LookSettings,
  MediaStageData,
  MemoryItem,
  PluginItem,
  QuizData,
  RoutineItem,
  SystemMetrics,
} from './lib/types';
import { useJarvisLive } from './lib/useJarvisLive';

const STORAGE_CONFIG = 'mark_lviii_config_v2';
const STORAGE_CONFIG_LEGACY = 'mark_lviii_config_v1';
const STORAGE_MEMORIES = 'mark_lviii_memories_v1';
const STORAGE_ROUTINES = 'mark_lviii_routines_v1';
const STORAGE_PLUGINS = 'mark_lviii_plugins_v1';

const DEFAULT_CONFIG: AssistantConfig = {
  assistantName: 'J.A.R.V.I.S',
  userName: '',
  accentColor: DEFAULT_UI_COLOR,
  voiceName: DEFAULT_VOICE,
  hudStyle: 'pulse',
  engineMode: 'live',
  thinkingLevel: 'MINIMAL',
  wakeWordEnabled: false,
  pushToTalkEnabled: true,
  morningBriefEnabled: true,
  autoStartEnabled: false,
  voiceEnabled: true,
  unlockPin: '',
  look: UI_LOOK_DEFAULTS,
};

const DEFAULT_PLUGINS: PluginItem[] = [
  {
    id: 'web_search',
    name: 'Web Search',
    category: 'Research',
    description: 'Live Google Search grounding with clickable source links.',
    enabled: true,
    source: 'builtin',
    settings: { max_results: 5 },
  },
  {
    id: 'weather_report',
    name: 'Weather Report',
    category: 'Live Data',
    description: 'Real-time weather & forecast via Open-Meteo.',
    enabled: true,
    source: 'builtin',
    settings: { unit: 'celsius', default_city: 'London' },
  },
  {
    id: 'flight_finder',
    name: 'Flight Finder',
    category: 'Travel',
    description: 'Search flights, routes, and live airline options.',
    enabled: true,
    source: 'builtin',
    settings: { currency: 'USD' },
  },
  {
    id: 'youtube_media',
    name: 'YouTube & Media Stage',
    category: 'Media',
    description: 'Play YouTube embeds, video URLs, and images on the centre stage.',
    enabled: true,
    source: 'builtin',
    settings: { start_muted: false },
  },
  {
    id: 'file_reviewer',
    name: 'Document & Code Reviewer',
    category: 'Analysis',
    description: 'Analyze files and generate structured severity reviews (Serious/Caution/Note).',
    enabled: true,
    source: 'builtin',
    settings: { structured_review: true },
  },
  {
    id: 'quiz_master',
    name: 'Quiz Master',
    category: 'Learning',
    description: 'Interactive multi-choice & free-response quizzes in the HUD.',
    enabled: true,
    source: 'academy',
    settings: { default_questions: 4 },
  },
  {
    id: 'task_scheduler',
    name: 'Tasks & Routines',
    category: 'Automation',
    description: 'Multi-step background research tasks & recurring routines.',
    enabled: true,
    source: 'academy',
    settings: { budget_minutes: 3 },
  },
  {
    id: 'remote_control',
    name: 'Remote Phone Dashboard',
    category: 'Control',
    description: 'QR-paired mobile control console with live transcript feed.',
    enabled: true,
    source: 'builtin',
    settings: {},
  },
];

const DEFAULT_ROUTINES: RoutineItem[] = [
  {
    id: 'rtn_briefing',
    name: 'Morning Briefing',
    description: 'Daily summary of weather, active tasks, and schedule.',
    schedule: 'Weekdays 08:30',
    prompt: 'Give me a concise morning briefing with current weather and pending tasks.',
    enabled: true,
    builtin: 'briefing',
    runs: 0,
  },
];

const DEFAULT_METRICS: SystemMetrics = {
  cpu: 12,
  mem: 42,
  gpu: -1,
  disk: 38,
  temp: -1,
  netMbps: 0.08,
  uptimeSeconds: 1420,
  processes: 48,
  platform: 'LINUX',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function nowStamp(): string {
  return new Date().toLocaleTimeString('en-GB', { hour12: false });
}

export default function App() {
  const [config, setConfig] = useState<AssistantConfig>(() => {
    const savedV2 = readJson<Partial<AssistantConfig> | null>(STORAGE_CONFIG, null);
    const legacy = savedV2 ? null : readJson<Partial<AssistantConfig> & { engineMode?: string }>(STORAGE_CONFIG_LEGACY, {});
    const saved = savedV2 || legacy || {};
    const safeEngine =
      saved.engineMode === 'interactions'
        ? 'interactions'
        : saved.engineMode === 'groq'
        ? 'groq'
        : 'live';
    const pulseMigrated = typeof localStorage !== 'undefined' && localStorage.getItem('mark_lviii_pulse_core_v1') === '1';
    let initialHudStyle: HudStyle = (saved.hudStyle as HudStyle) || 'pulse';
    if (!pulseMigrated) {
      initialHudStyle = 'pulse';
      try {
        localStorage.setItem('mark_lviii_pulse_core_v1', '1');
      } catch {
        // ignore storage errors
      }
    }
    return {
      ...DEFAULT_CONFIG,
      ...saved,
      hudStyle: initialHudStyle,
      engineMode: safeEngine,
      thinkingLevel: savedV2 ? (saved.thinkingLevel || 'MINIMAL') : 'MINIMAL',
      voiceEnabled: saved.voiceEnabled ?? true,
      look: {
        ...UI_LOOK_DEFAULTS,
        ...(saved.look || {}),
        modules: { ...UI_LOOK_DEFAULTS.modules, ...(saved.look?.modules || {}) },
      },
    };
  });

  const [memories, setMemories] = useState<MemoryItem[]>(() =>
    readJson<MemoryItem[]>(STORAGE_MEMORIES, [])
  );
  const [routines, setRoutines] = useState<RoutineItem[]>(() =>
    readJson<RoutineItem[]>(STORAGE_ROUTINES, DEFAULT_ROUTINES)
  );
  const [plugins, setPlugins] = useState<PluginItem[]>(() =>
    readJson<PluginItem[]>(STORAGE_PLUGINS, DEFAULT_PLUGINS)
  );
  const [tasks, setTasks] = useState<BackgroundTask[]>([]);
  const [metrics, setMetrics] = useState<SystemMetrics>(DEFAULT_METRICS);
  const [netSamples, setNetSamples] = useState<number[]>(() => Array(28).fill(0.05));

  const [logs, setLogs] = useState<LogEntry[]>(() => [
    {
      id: 'boot-1',
      tag: 'sys',
      label: 'SYSTEM',
      text: `${DEFAULT_CONFIG.assistantName} Mark LVIII online. Unmute [F4] for Gemini Live voice or type a command.`,
      timestamp: nowStamp(),
    },
  ]);

  const [contentPanel, setContentPanel] = useState<ContentPanelData | null>(null);
  const [quizPanel, setQuizPanel] = useState<QuizData | null>(null);
  const [mediaStage, setMediaStage] = useState<MediaStageData | null>(null);
  const [confirmPrompt, setConfirmPrompt] = useState<ConfirmPromptData | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  const [activeOverlay, setActiveOverlay] = useState<ActiveOverlay>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [locked, setLocked] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileHudTab>('core');
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const [selectedMicId, setSelectedMicId] = useState('');
  const [selectedSpeakerId, setSelectedSpeakerId] = useState('');
  const [groqConfigured, setGroqConfigured] = useState(false);

  useEffect(() => {
    fetch('/api/providers')
      .then((r) => r.json())
      .then((d) => setGroqConfigured(Boolean(d?.groqConfigured)))
      .catch(() => {});
  }, [activeOverlay]);

  // Panel & Center refs for animated 45° HUD connector lines
  const centerStageRef = useRef<HTMLDivElement | null>(null);
  const sysRef = useRef<HTMLDivElement | null>(null);
  const winRef = useRef<HTMLDivElement | null>(null);
  const netRef = useRef<HTMLDivElement | null>(null);
  const statusRef = useRef<HTMLDivElement | null>(null);
  const tasksRef = useRef<HTMLDivElement | null>(null);
  const commRef = useRef<HTMLDivElement | null>(null);
  const cmdRef = useRef<HTMLDivElement | null>(null);

  const panelRefs = useMemo(
    () => [
      { side: 'left' as const, ref: sysRef },
      { side: 'left' as const, ref: winRef },
      { side: 'left' as const, ref: netRef },
      { side: 'left' as const, ref: statusRef },
      { side: 'left' as const, ref: tasksRef },
      { side: 'right' as const, ref: commRef },
      { side: 'right' as const, ref: cmdRef },
    ],
    []
  );

  // Derive Mark LVIII HSV hue-shifted palette and sync CSS variables
  const pal = useMemo(() => derivePalette(config.accentColor), [config.accentColor]);
  useEffect(() => {
    syncCssPalette(pal);
  }, [pal]);

  // Persist config, memories, routines, plugins + sync server state
  useEffect(() => {
    localStorage.setItem(STORAGE_CONFIG, JSON.stringify(config));
  }, [config]);

  useEffect(() => {
    localStorage.setItem(STORAGE_MEMORIES, JSON.stringify(memories));
    fetch('/api/state/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memories, routines }),
    }).catch(() => {});
  }, [memories, routines]);

  useEffect(() => {
    localStorage.setItem(STORAGE_ROUTINES, JSON.stringify(routines));
  }, [routines]);

  useEffect(() => {
    localStorage.setItem(STORAGE_PLUGINS, JSON.stringify(plugins));
  }, [plugins]);

  const appendLog = useCallback((tag: LogEntry['tag'], label: string, text: string) => {
    setLogs((prev) => [
      ...prev.slice(-120),
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        tag,
        label: label.toUpperCase(),
        text,
        timestamp: nowStamp(),
      },
    ]);
  }, []);

  const streamAiLog = useCallback((id: string, label: string, fullText: string) => {
    setLogs((prev) => {
      const idx = prev.findIndex((e) => e.id === id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], text: fullText };
        return next;
      }
      return [
        ...prev.slice(-120),
        {
          id,
          tag: 'ai',
          label: label.toUpperCase(),
          text: fullText,
          timestamp: nowStamp(),
        },
      ];
    });
  }, []);

  const updateConfig = useCallback((patch: Partial<AssistantConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateLook = useCallback((patch: Partial<LookSettings>) => {
    setConfig((prev) => ({
      ...prev,
      look: { ...prev.look, ...patch },
    }));
  }, []);

  const sendCommandRef = useRef<(txt: string) => void>(() => {});

  const handleHudEvent = useCallback(
    (ev: { type: string; data: Record<string, unknown> }) => {
      const d = ev.data || {};
      switch (ev.type) {
        case 'content':
          setContentPanel({
            mode: (d.mode as ContentPanelData['mode']) || 'text',
            title: String(d.title || 'OUTPUT'),
            timestamp: nowStamp(),
            text: typeof d.text === 'string' ? d.text : undefined,
            language: typeof d.language === 'string' ? d.language : undefined,
            summary: typeof d.summary === 'string' ? d.summary : undefined,
            findings: Array.isArray(d.findings) ? d.findings : undefined,
            unclear: Array.isArray(d.unclear) ? d.unclear : undefined,
            sources: Array.isArray(d.sources) ? d.sources : undefined,
          });
          break;
        case 'quiz':
          setQuizPanel({
            topic: String(d.topic || 'Knowledge Check'),
            questions: Array.isArray(d.questions) ? d.questions : [],
          });
          break;
        case 'media':
          setMediaStage({
            kind: (d.kind as MediaStageData['kind']) || 'video',
            title: String(d.title || 'MEDIA STAGE'),
            url: String(d.url || ''),
            embedUrl: typeof d.embedUrl === 'string' ? d.embedUrl : undefined,
            muted: Boolean(d.muted),
          });
          break;
        case 'media_control':
          if (d.action === 'close') setMediaStage(null);
          else if (d.action === 'mute') setMediaStage((m) => (m ? { ...m, muted: true } : null));
          else if (d.action === 'unmute') setMediaStage((m) => (m ? { ...m, muted: false } : null));
          break;
        case 'confirm':
          setConfirmPrompt({
            id: String(d.id || Date.now()),
            title: String(d.title || 'ACTION'),
            detail: String(d.detail || ''),
          });
          break;
        case 'lock':
          setLocked(true);
          break;
        case 'appearance': {
          const patch: Partial<AssistantConfig> = {};
          const lookPatch: Partial<LookSettings> = {};
          if (typeof d.accentColor === 'string') patch.accentColor = d.accentColor;
          if (typeof d.hudStyle === 'string') patch.hudStyle = d.hudStyle as HudStyle;
          if (typeof d.backdrop === 'string') lookPatch.backdrop = d.backdrop as LookSettings['backdrop'];
          if (typeof d.panels === 'string') lookPatch.panels = d.panels as LookSettings['panels'];
          if (typeof d.motion === 'string') lookPatch.motion = d.motion as LookSettings['motion'];
          if (typeof d.glow === 'number' && Number.isFinite(d.glow)) {
            lookPatch.glow = Math.max(0, Math.min(100, d.glow));
          }
          if (Object.keys(patch).length) updateConfig(patch);
          if (Object.keys(lookPatch).length) updateLook(lookPatch);
          break;
        }
        case 'memory_sync':
          if (Array.isArray(d.memories)) setMemories(d.memories as MemoryItem[]);
          break;
        case 'routine_sync':
          if (Array.isArray(d.routines)) setRoutines(d.routines as RoutineItem[]);
          break;
        case 'task_sync':
          if (Array.isArray(d.tasks)) setTasks(d.tasks as BackgroundTask[]);
          break;
        case 'log':
          if (typeof d.remoteCommand === 'string' && d.remoteCommand.trim()) {
            sendCommandRef.current(d.remoteCommand);
          } else if (typeof d.line === 'string') {
            appendLog('sys', 'REMOTE', d.line);
          }
          break;
      }
    },
    [appendLog, updateConfig, updateLook]
  );

  const live = useJarvisLive(
    config,
    memories,
    plugins,
    selectedMicId,
    selectedSpeakerId,
    {
      onHudEvent: handleHudEvent,
      onLog: appendLog,
      onStreamAi: streamAiLog,
    }
  );
  sendCommandRef.current = (t: string) => void live.sendTextCommand(t);

  // Poll /api/metrics every 2s & /api/tasks every 3s
  useEffect(() => {
    const fetchMetrics = () => {
      fetch('/api/metrics')
        .then((r) => r.json())
        .then((m: SystemMetrics) => {
          setMetrics(m);
          setNetSamples((prev) => [...prev.slice(-27), m.netMbps]);
        })
        .catch(() => {});
    };
    const fetchTasks = () => {
      fetch('/api/tasks')
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.tasks)) setTasks(d.tasks);
        })
        .catch(() => {});
    };
    fetchMetrics();
    fetchTasks();
    const mId = setInterval(fetchMetrics, 2000);
    const tId = setInterval(fetchTasks, 3000);
    return () => {
      clearInterval(mId);
      clearInterval(tId);
    };
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  // Global keyboard shortcuts: F4 Mute, F11 Fullscreen, ESC Interrupt/Close, Space PTT
  useEffect(() => {
    const pttHeld = { active: false };
    const isTyping = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      if (!el) return false;
      return ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (locked) return;
      if (e.key === 'F4') {
        e.preventDefault();
        void live.setMicMuted(!live.muted);
      } else if (e.key === 'F11') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === 'Escape') {
        if (activeOverlay) setActiveOverlay(null);
        else if (setupOpen || controlsOpen) {
          setSetupOpen(false);
          setControlsOpen(false);
        } else {
          live.interrupt();
        }
      } else if (
        e.code === 'Space' &&
        config.pushToTalkEnabled &&
        !pttHeld.active &&
        !isTyping(e.target) &&
        !activeOverlay
      ) {
        if (live.muted) {
          e.preventDefault();
          pttHeld.active = true;
          void live.setMicMuted(false);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && pttHeld.active) {
        pttHeld.active = false;
        void live.setMicMuted(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [activeOverlay, config.pushToTalkEnabled, controlsOpen, live, locked, setupOpen, toggleFullscreen]);

  // File drop & review handler
  const handleFilePicked = async (file: File, mode: 'analyze' | 'review') => {
    setUploadedFileName(file.name);
    appendLog('file', 'FILE', `Uploading ${file.name} (${mode.toUpperCase()})...`);
    try {
      const isText =
        file.type.startsWith('text/') ||
        /\.(txt|md|json|ts|tsx|js|jsx|py|csv|yaml|yml|html|css|sql|log)$/i.test(file.name);

      let body: Record<string, unknown>;
      if (isText) {
        const textContent = await file.text();
        body = {
          fileName: file.name,
          mimeType: file.type || 'text/plain',
          textContent,
          mode,
          assistantName: config.assistantName,
        };
      } else {
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let bin = '';
        for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
        body = {
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Data: btoa(bin),
          mode,
          assistantName: config.assistantName,
        };
      }

      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');

      if (data.mode === 'review' && data.review) {
        setContentPanel({
          mode: 'review',
          title: file.name,
          timestamp: nowStamp(),
          summary: data.review.summary,
          findings: data.review.findings,
          unclear: data.review.unclear,
        });
      } else {
        setContentPanel({
          mode: 'text',
          title: file.name.toUpperCase(),
          timestamp: nowStamp(),
          text: data.text || data.reply,
        });
      }
      if (data.reply) {
        appendLog('ai', config.assistantName, data.reply);
        if (config.voiceEnabled) void live.speakText(data.reply);
      }
    } catch (err) {
      appendLog('err', 'FILE', err instanceof Error ? err.message : 'File processing failed');
    }
  };

  const handleQuickAction = (actionId: string) => {
    switch (actionId) {
      case 'search':
        if (!isDesktop) setMobileTab('comms');
        void live.sendTextCommand('Search the web for today’s top technology headlines and summarize.');
        break;
      case 'weather':
        if (!isDesktop) setMobileTab('comms');
        void live.sendTextCommand('Check the current live weather report for London.');
        break;
      case 'code':
        if (!isDesktop) setMobileTab('core');
        setContentPanel({
          mode: 'code',
          title: 'DEV AGENT WORKSPACE',
          language: 'typescript',
          timestamp: nowStamp(),
          text: '// Ask J.A.R.V.I.S to write, refactor, or review code in the command bar below.\n// Example: "Write a clean TypeScript binary search and display it."',
        });
        break;
      case 'quiz':
        if (!isDesktop) setMobileTab('core');
        void live.sendTextCommand('Create an interactive 4-question science & tech quiz using create_quiz.');
        break;
      case 'brief':
        if (!isDesktop) setMobileTab('comms');
        void live.sendTextCommand('Give me my morning briefing now.');
        break;
      case 'remote':
        setActiveOverlay('remote');
        break;
    }
  };

  const handleSetEngineMode = useCallback(
    (nextMode: AssistantConfig['engineMode']) => {
      if (nextMode === config.engineMode) return;
      updateConfig({ engineMode: nextMode });
      if (nextMode === 'groq') {
        appendLog(
          'sys',
          'ENGINE',
          groqConfigured
            ? 'Switched to GROQ FAST LPU with pipelined instant voice response.'
            : 'Switched to GROQ FAST mode (set GROQ_API_KEY in Settings → Secrets; using fast Gemini fallback meanwhile).'
        );
      } else {
        appendLog('sys', 'ENGINE', 'Switched to GEMINI LIVE & Flash engine.');
        if (nextMode === 'live' && !live.muted) {
          setTimeout(() => live.restartLiveIfActive(), 80);
        }
      }
    },
    [appendLog, config.engineMode, groqConfigured, live, updateConfig]
  );

  const engineLabel =
    config.engineMode === 'groq'
      ? 'GROQ FAST'
      : config.engineMode === 'live'
      ? 'GEMINI LIVE'
      : 'GEMINI FAST';

  return (
    <div
      className="relative w-screen h-[100dvh] overflow-hidden flex flex-col select-none"
      style={{ backgroundColor: pal.BG, color: pal.TEXT }}
    >
      <OfflineIndicator pal={pal} />
      {/* Layer 0: Live HUD ground grid / hex / stars + animated 45° elbow connectors */}
      <HudBackgroundCanvas
        pal={pal}
        look={config.look}
        hudStyle={config.hudStyle}
        centerStageRef={centerStageRef}
        panelRefs={panelRefs}
        mediaActive={Boolean(mediaStage)}
      />

      {/* Layer 1: Header Bar */}
      <HeaderBar
        assistantName={config.assistantName}
        state={live.state}
        muted={live.muted}
        voiceName={config.voiceName}
        onOpenVoicePicker={() => setActiveOverlay('voice')}
        pal={pal}
        look={config.look}
      />

      {/* Layer 2: Main Responsive HUD Deck */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col lg:flex-row gap-2 lg:gap-3 px-2.5 lg:px-3.5 py-1.5 lg:py-2 overflow-hidden">
        {isDesktop ? (
          <>
            {/* Desktop Left Telemetry Rail */}
            <LeftModules
              pal={pal}
              look={config.look}
              metrics={metrics}
              netSamples={netSamples}
              engineLabel={engineLabel}
              voiceName={config.voiceName}
              tasks={tasks}
              routines={routines}
              onInspectTask={(task) => {
                setContentPanel({
                  mode: 'text',
                  title: `TASK · ${task.title.toUpperCase()}`,
                  timestamp: nowStamp(),
                  text:
                    task.report ||
                    task.result ||
                    task.error ||
                    task.events.map((e) => `• ${e.text}`).join('\n') ||
                    `Status: ${task.status.toUpperCase()}`,
                });
              }}
              onInspectRoutine={(r) => {
                setContentPanel({
                  mode: 'text',
                  title: `ROUTINE · ${r.name.toUpperCase()}`,
                  timestamp: nowStamp(),
                  text: `Schedule: ${r.schedule}\nPrompt: ${r.prompt}\nStatus: ${r.enabled ? 'ENABLED' : 'PAUSED'}\nRuns: ${r.runs}`,
                });
              }}
              onToggleRoutine={(id) => {
                setRoutines((prev) =>
                  prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
                );
              }}
              onQuickAction={handleQuickAction}
              panelRefs={{
                systems: sysRef,
                windows: winRef,
                network: netRef,
                status: statusRef,
                tasks: tasksRef,
              }}
            />

            {/* Desktop Center Holographic Stage + Sub-Panels */}
            <section className="flex-1 min-w-0 min-h-0 flex flex-col">
              <HudCenterCanvas
                containerRef={centerStageRef}
                pal={pal}
                look={config.look}
                hudStyle={config.hudStyle}
                state={live.state}
                speaking={live.speaking}
                muted={live.muted}
                audioLevelRef={live.audioLevelRef}
                metrics={metrics}
                assistantName={config.assistantName}
                cameraOn={live.cameraOn}
                videoRef={live.videoRef}
                media={mediaStage}
                onCloseMedia={() => setMediaStage(null)}
                onToggleMediaMute={() =>
                  setMediaStage((m) => (m ? { ...m, muted: !m.muted } : null))
                }
              />

              {contentPanel && (
                <CenterContentPanel
                  pal={pal}
                  content={contentPanel}
                  onClose={() => setContentPanel(null)}
                />
              )}

              {quizPanel && (
                <CenterQuizPanel
                  pal={pal}
                  quiz={quizPanel}
                  onSubmitResults={(summaryText) => {
                    appendLog('quiz', 'QUIZ', summaryText);
                    void live.sendTextCommand(summaryText);
                  }}
                  onClose={() => setQuizPanel(null)}
                />
              )}
            </section>

            {/* Desktop Right Communications + Command Rail */}
            <RightModules
              pal={pal}
              look={config.look}
              logs={logs}
              muted={live.muted}
              voiceEnabled={config.voiceEnabled}
              voiceName={config.voiceName}
              engineMode={config.engineMode}
              groqConfigured={groqConfigured}
              cameraOn={live.cameraOn}
              liveConnected={live.liveConnected}
              busy={live.busy}
              uploadedFileName={uploadedFileName}
              onSendText={(t) => void live.sendTextCommand(t)}
              onFilePicked={(f, m) => void handleFilePicked(f, m)}
              onToggleMute={() => void live.setMicMuted(!live.muted)}
              onToggleVoice={() => {
                if (config.voiceEnabled) live.stopPlayback();
                updateConfig({ voiceEnabled: !config.voiceEnabled });
              }}
              onOpenVoicePicker={() => setActiveOverlay('voice')}
              onSetEngineMode={handleSetEngineMode}
              onInterrupt={live.interrupt}
              onToggleCamera={() => void live.toggleCamera()}
              panelRefs={{ comm: commRef, cmd: cmdRef }}
            />
          </>
        ) : mobileTab === 'systems' ? (
          <LeftModules
            className="w-full flex-1 min-h-0 overflow-y-auto hud-scroll grid grid-cols-1 sm:grid-cols-2 auto-rows-max gap-2.5 pb-2 z-10"
            pal={pal}
            look={config.look}
            metrics={metrics}
            netSamples={netSamples}
            engineLabel={engineLabel}
            voiceName={config.voiceName}
            tasks={tasks}
            routines={routines}
            onInspectTask={(task) => {
              setMobileTab('core');
              setContentPanel({
                mode: 'text',
                title: `TASK · ${task.title.toUpperCase()}`,
                timestamp: nowStamp(),
                text:
                  task.report ||
                  task.result ||
                  task.error ||
                  task.events.map((e) => `• ${e.text}`).join('\n') ||
                  `Status: ${task.status.toUpperCase()}`,
              });
            }}
            onInspectRoutine={(r) => {
              setMobileTab('core');
              setContentPanel({
                mode: 'text',
                title: `ROUTINE · ${r.name.toUpperCase()}`,
                timestamp: nowStamp(),
                text: `Schedule: ${r.schedule}\nPrompt: ${r.prompt}\nStatus: ${r.enabled ? 'ENABLED' : 'PAUSED'}\nRuns: ${r.runs}`,
              });
            }}
            onToggleRoutine={(id) => {
              setRoutines((prev) =>
                prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
              );
            }}
            onQuickAction={handleQuickAction}
            panelRefs={{
              systems: sysRef,
              windows: winRef,
              network: netRef,
              status: statusRef,
              tasks: tasksRef,
            }}
          />
        ) : mobileTab === 'comms' ? (
          <div className="w-full flex-1 min-h-0 flex flex-col gap-1.5">
            {contentPanel && (
              <CenterContentPanel
                pal={pal}
                content={contentPanel}
                onClose={() => setContentPanel(null)}
              />
            )}
            {quizPanel && (
              <CenterQuizPanel
                pal={pal}
                quiz={quizPanel}
                onSubmitResults={(summaryText) => {
                  appendLog('quiz', 'QUIZ', summaryText);
                  void live.sendTextCommand(summaryText);
                }}
                onClose={() => setQuizPanel(null)}
              />
            )}
            <RightModules
              className="w-full flex-1 min-h-0 flex flex-col gap-2 z-10"
              pal={pal}
              look={config.look}
              logs={logs}
              muted={live.muted}
              voiceEnabled={config.voiceEnabled}
              voiceName={config.voiceName}
              engineMode={config.engineMode}
              groqConfigured={groqConfigured}
              cameraOn={live.cameraOn}
              liveConnected={live.liveConnected}
              busy={live.busy}
              uploadedFileName={uploadedFileName}
              onSendText={(t) => void live.sendTextCommand(t)}
              onFilePicked={(f, m) => void handleFilePicked(f, m)}
              onToggleMute={() => void live.setMicMuted(!live.muted)}
              onToggleVoice={() => {
                if (config.voiceEnabled) live.stopPlayback();
                updateConfig({ voiceEnabled: !config.voiceEnabled });
              }}
              onOpenVoicePicker={() => setActiveOverlay('voice')}
              onSetEngineMode={handleSetEngineMode}
              onInterrupt={live.interrupt}
              onToggleCamera={() => void live.toggleCamera()}
              panelRefs={{ comm: commRef, cmd: cmdRef }}
            />
          </div>
        ) : (
          <section className="w-full flex-1 min-w-0 min-h-0 flex flex-col gap-1.5">
            <HudCenterCanvas
              containerRef={centerStageRef}
              pal={pal}
              look={config.look}
              hudStyle={config.hudStyle}
              state={live.state}
              speaking={live.speaking}
              muted={live.muted}
              audioLevelRef={live.audioLevelRef}
              metrics={metrics}
              assistantName={config.assistantName}
              cameraOn={live.cameraOn}
              videoRef={live.videoRef}
              media={mediaStage}
              onCloseMedia={() => setMediaStage(null)}
              onToggleMediaMute={() =>
                setMediaStage((m) => (m ? { ...m, muted: !m.muted } : null))
              }
            />

            {contentPanel && (
              <CenterContentPanel
                pal={pal}
                content={contentPanel}
                onClose={() => setContentPanel(null)}
              />
            )}

            {quizPanel && (
              <CenterQuizPanel
                pal={pal}
                quiz={quizPanel}
                onSubmitResults={(summaryText) => {
                  appendLog('quiz', 'QUIZ', summaryText);
                  void live.sendTextCommand(summaryText);
                }}
                onClose={() => setQuizPanel(null)}
              />
            )}

            <RightModules
              compactCoreOnly
              onSwitchToComms={() => setMobileTab('comms')}
              className="w-full shrink-0 flex flex-col gap-1.5 z-10"
              pal={pal}
              look={config.look}
              logs={logs}
              muted={live.muted}
              voiceEnabled={config.voiceEnabled}
              voiceName={config.voiceName}
              engineMode={config.engineMode}
              groqConfigured={groqConfigured}
              cameraOn={live.cameraOn}
              liveConnected={live.liveConnected}
              busy={live.busy}
              uploadedFileName={uploadedFileName}
              onSendText={(t) => void live.sendTextCommand(t)}
              onFilePicked={(f, m) => void handleFilePicked(f, m)}
              onToggleMute={() => void live.setMicMuted(!live.muted)}
              onToggleVoice={() => {
                if (config.voiceEnabled) live.stopPlayback();
                updateConfig({ voiceEnabled: !config.voiceEnabled });
              }}
              onOpenVoicePicker={() => setActiveOverlay('voice')}
              onSetEngineMode={handleSetEngineMode}
              onInterrupt={live.interrupt}
              onToggleCamera={() => void live.toggleCamera()}
              panelRefs={{ comm: commRef, cmd: cmdRef }}
            />
          </section>
        )}
      </main>

      {/* Layer 3: Bottom Dock */}
      <Dock
        pal={pal}
        engineLabel={engineLabel}
        muted={live.muted}
        setupOpen={setupOpen}
        controlsOpen={controlsOpen}
        mobileTab={mobileTab}
        onSelectMobileTab={(tab) => {
          setSetupOpen(false);
          setControlsOpen(false);
          setMobileTab(tab);
        }}
        onToggleSetup={() => {
          setControlsOpen(false);
          setSetupOpen((v) => !v);
        }}
        onToggleControls={() => {
          setSetupOpen(false);
          setControlsOpen((v) => !v);
        }}
        onOpenVoicePicker={() => {
          setSetupOpen(false);
          setControlsOpen(false);
          setActiveOverlay('voice');
        }}
        onOpenAppearance={() => {
          setSetupOpen(false);
          setControlsOpen(false);
          setActiveOverlay('appearance');
        }}
        onOpenPlugins={() => {
          setSetupOpen(false);
          setControlsOpen(false);
          setActiveOverlay('plugins');
        }}
        onOpenMemory={() => {
          setSetupOpen(false);
          setControlsOpen(false);
          setActiveOverlay('memory');
        }}
        onToggleFullscreen={toggleFullscreen}
      />

      {/* Dock Drawers */}
      {setupOpen && (
        <SetupDrawer
          pal={pal}
          config={config}
          onOpenOverlay={(ov) => setActiveOverlay(ov)}
          onToggleAutoStart={() =>
            updateConfig({ autoStartEnabled: !config.autoStartEnabled })
          }
          onLockHud={() => setLocked(true)}
          onClose={() => setSetupOpen(false)}
        />
      )}

      {controlsOpen && (
        <ControlsDrawer
          pal={pal}
          config={config}
          cameraOn={live.cameraOn}
          muted={live.muted}
          onToggleFullscreen={toggleFullscreen}
          onToggleMorningBrief={() =>
            updateConfig({ morningBriefEnabled: !config.morningBriefEnabled })
          }
          onToggleWakeWord={() =>
            updateConfig({ wakeWordEnabled: !config.wakeWordEnabled })
          }
          onTogglePushToTalk={() =>
            updateConfig({ pushToTalkEnabled: !config.pushToTalkEnabled })
          }
          onCycleHudStyle={() => {
            const order: HudStyle[] = ['pulse', 'deck', 'core', 'face'];
            const next = order[(order.indexOf(config.hudStyle) + 1) % order.length];
            updateConfig({ hudStyle: next });
          }}
          onCycleVoice={() => {
            const idx = AVAILABLE_VOICES.indexOf(config.voiceName);
            const next = AVAILABLE_VOICES[(idx + 1) % AVAILABLE_VOICES.length];
            updateConfig({ voiceName: next });
            setTimeout(() => live.restartLiveIfActive(), 100);
          }}
          onToggleEngine={() =>
            handleSetEngineMode(config.engineMode === 'groq' ? 'live' : 'groq')
          }
          onToggleCamera={() => void live.toggleCamera()}
          onToggleMute={() => void live.setMicMuted(!live.muted)}
          onToggleVoice={() => {
            if (config.voiceEnabled) live.stopPlayback();
            updateConfig({ voiceEnabled: !config.voiceEnabled });
          }}
          onClose={() => setControlsOpen(false)}
        />
      )}

      {/* Confirmation Banner */}
      {confirmPrompt && (
        <ConfirmBanner
          pal={pal}
          prompt={confirmPrompt}
          onResolve={(approved) => {
            const label = confirmPrompt.title;
            setConfirmPrompt(null);
            appendLog('sys', 'CONFIRM', `${label}: ${approved ? 'APPROVED' : 'CANCELLED'}`);
            if (approved) {
              void live.sendTextCommand(`User confirmed action: ${label}`);
            }
          }}
        />
      )}

      {/* Overlays & Security Lock Screen (Lazy-Loaded) */}
      <Suspense fallback={null}>
        {activeOverlay === 'voice' && (
          <VoiceOverlay
            pal={pal}
            currentVoice={config.voiceName}
            onSelectVoice={(voice) => {
              updateConfig({ voiceName: voice, voiceEnabled: true });
              setTimeout(() => live.restartLiveIfActive(), 100);
            }}
            onTestVoice={(voice) => {
              const sample =
                voice === 'Zephyr'
                  ? 'Hello, I am Zephyr. I speak naturally across languages.'
                  : `${config.assistantName} voice systems active.`;
              updateConfig({ voiceName: voice, voiceEnabled: true });
              setTimeout(() => void live.speakText(sample), 40);
            }}
            onClose={() => setActiveOverlay(null)}
          />
        )}

        {activeOverlay === 'appearance' && (
          <AppearanceOverlay
            pal={pal}
            config={config}
            onUpdateConfig={updateConfig}
            onUpdateLook={updateLook}
            onClose={() => setActiveOverlay(null)}
          />
        )}

        {activeOverlay === 'customize' && (
          <CustomizeOverlay
            pal={pal}
            config={config}
            onTestVoice={(voice) => {
              const sample =
                voice === 'Zephyr'
                  ? 'Hello, I am Zephyr. I can speak naturally across languages.'
                  : `${config.assistantName} voice systems active.`;
              updateConfig({ voiceName: voice, voiceEnabled: true });
              setTimeout(() => void live.speakText(sample), 40);
            }}
            onSave={(patch) => {
              updateConfig(patch);
              setTimeout(() => live.restartLiveIfActive(), 100);
            }}
            onClose={() => setActiveOverlay(null)}
          />
        )}

        {activeOverlay === 'providers' && (
          <ProvidersOverlay
            pal={pal}
            config={config}
            liveConnected={live.liveConnected}
            onUpdateConfig={updateConfig}
            onClose={() => setActiveOverlay(null)}
          />
        )}

        {activeOverlay === 'memory' && (
          <MemoryOverlay
            pal={pal}
            memories={memories}
            onAddMemory={(item) => {
              setMemories((prev) => [
                ...prev,
                {
                  ...item,
                  id: `mem_${Date.now()}`,
                  updatedAt: Date.now(),
                },
              ]);
            }}
            onDeleteMemory={(id) =>
              setMemories((prev) => prev.filter((m) => m.id !== id))
            }
            onClose={() => setActiveOverlay(null)}
          />
        )}

        {activeOverlay === 'plugins' && (
          <PluginsOverlay
            pal={pal}
            plugins={plugins}
            onTogglePlugin={(id) =>
              setPlugins((prev) =>
                prev.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p))
              )
            }
            onOpenSettings={() => setActiveOverlay('plugin-settings')}
            onClose={() => setActiveOverlay(null)}
          />
        )}

        {activeOverlay === 'plugin-settings' && (
          <PluginSettingsOverlay
            pal={pal}
            plugins={plugins}
            onUpdatePluginSetting={(id, key, val) =>
              setPlugins((prev) =>
                prev.map((p) =>
                  p.id === id ? { ...p, settings: { ...p.settings, [key]: val } } : p
                )
              )
            }
            onClose={() => setActiveOverlay(null)}
          />
        )}

        {activeOverlay === 'audio' && (
          <AudioDeviceOverlay
            pal={pal}
            micId={selectedMicId}
            speakerId={selectedSpeakerId}
            onSelectMic={setSelectedMicId}
            onSelectSpeaker={setSelectedSpeakerId}
            onClose={() => setActiveOverlay(null)}
          />
        )}

        {activeOverlay === 'remote' && (
          <RemoteOverlay pal={pal} onClose={() => setActiveOverlay(null)} />
        )}

        {activeOverlay === 'pin' && (
          <PinOverlay
            pal={pal}
            currentPin={config.unlockPin}
            onSavePin={(pin) => updateConfig({ unlockPin: pin })}
            onLockNow={() => setLocked(true)}
            onClose={() => setActiveOverlay(null)}
          />
        )}

        {locked && (
          <LockScreen
            pal={pal}
            assistantName={config.assistantName}
            unlockPin={config.unlockPin}
            onUnlock={() => setLocked(false)}
          />
        )}
      </Suspense>
    </div>
  );
}
