export type HudStyle = 'pulse' | 'deck' | 'face' | 'core';
export type PanelsMode = 'hud' | 'classic';
export type MotionMode = 'full' | 'calm' | 'off';
export type BackdropMode = 'grid' | 'hex' | 'stars' | 'plain';

export type AssistantState =
  | 'INITIALISING'
  | 'LISTENING'
  | 'SPEAKING'
  | 'THINKING'
  | 'PROCESSING'
  | 'MUTED'
  | 'STANDBY'
  | 'SLEEPING'
  | 'ONLINE';

export type VoiceName = 'Charon' | 'Puck' | 'Kore' | 'Fenrir' | 'Aoede' | 'Zephyr';

export interface LookSettings {
  panels: PanelsMode;
  motion: MotionMode;
  backdrop: BackdropMode;
  glow: number;
  glass: number;
  parallax: boolean;
  scanlines: boolean;
  boot: boolean;
  modules: {
    systems: boolean;
    windows: boolean;
    network: boolean;
    status: boolean;
    tasks: boolean;
  };
}

export interface AssistantConfig {
  assistantName: string;
  userName: string;
  accentColor: string;
  voiceName: VoiceName;
  hudStyle: HudStyle;
  engineMode: 'live' | 'groq' | 'interactions';
  thinkingLevel: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH';
  wakeWordEnabled: boolean;
  pushToTalkEnabled: boolean;
  morningBriefEnabled: boolean;
  autoStartEnabled: boolean;
  voiceEnabled: boolean;
  unlockPin: string;
  look: LookSettings;
}

export interface LogEntry {
  id: string;
  tag: 'you' | 'ai' | 'sys' | 'err' | 'file' | 'quiz';
  label: string;
  text: string;
  timestamp: string;
}

export interface SystemMetrics {
  cpu: number;
  mem: number;
  gpu: number;
  disk: number;
  temp: number;
  netMbps: number;
  uptimeSeconds: number;
  processes: number;
  platform: string;
}

export interface BackgroundTask {
  id: string;
  title: string;
  status: 'running' | 'queued' | 'scheduled' | 'waiting_quota' | 'done' | 'failed' | 'cancelled';
  usedSeconds: number;
  budgetMinutes: number;
  rounds: number;
  result?: string;
  report?: string;
  error?: string;
  events: Array<{ kind: string; text: string; ts: number }>;
  notBefore?: number;
}

export interface RoutineItem {
  id: string;
  name: string;
  description: string;
  schedule: string;
  prompt: string;
  enabled: boolean;
  quiet?: boolean;
  builtin?: string;
  runs: number;
  lastRun?: number;
  lastResult?: string;
  nextTs?: number;
}

export interface MemoryItem {
  id: string;
  category: 'identity' | 'preference' | 'fact' | 'project' | 'routine';
  key: string;
  value: string;
  updatedAt: number;
}

export interface PluginItem {
  id: string;
  name: string;
  category: string;
  description: string;
  enabled: boolean;
  source: 'builtin' | 'academy';
  settings: Record<string, string | boolean | number>;
}

export interface ReviewFinding {
  severity: 'serious' | 'caution' | 'note';
  heading: string;
  detail?: string;
  quote?: string;
  suggestion?: string;
}

export interface ContentPanelData {
  mode: 'text' | 'code' | 'review';
  title: string;
  timestamp: string;
  text?: string;
  language?: string;
  summary?: string;
  findings?: ReviewFinding[];
  unclear?: string[];
  sources?: Array<{ url: string; title?: string }>;
}

export interface QuizQuestion {
  question: string;
  options?: string[];
  answer?: string;
  explanation?: string;
}

export interface QuizData {
  topic: string;
  questions: QuizQuestion[];
}

export interface MediaStageData {
  kind: 'video' | 'youtube' | 'image';
  title: string;
  url: string;
  embedUrl?: string;
  muted?: boolean;
}

export interface ConfirmPromptData {
  id: string;
  title: string;
  detail: string;
}

export interface RemotePairingInfo {
  key: string;
  url: string;
  qrDataUrl: string;
  devices: Array<{ id: string; label: string; connectedAt: number; ip: string }>;
}

export type ActiveOverlay =
  | null
  | 'voice'
  | 'appearance'
  | 'customize'
  | 'providers'
  | 'memory'
  | 'plugins'
  | 'plugin-settings'
  | 'audio'
  | 'remote'
  | 'pin';
