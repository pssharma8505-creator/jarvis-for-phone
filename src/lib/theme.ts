import type { LookSettings, VoiceName } from './types';

export const APP_VERSION = 'MARK LVIII';
export const APP_PROTOCOL = 'LVIII';

export const AVAILABLE_VOICES: VoiceName[] = ['Charon', 'Puck', 'Kore', 'Fenrir', 'Aoede', 'Zephyr'];
export const DEFAULT_VOICE: VoiceName = 'Charon';

export const VOICE_META: Record<VoiceName, { label: string; tag: string }> = {
  Charon: { label: 'CHARON', tag: 'Default · Deep' },
  Puck: { label: 'PUCK', tag: 'Upbeat' },
  Kore: { label: 'KORE', tag: 'Female · Firm' },
  Fenrir: { label: 'FENRIR', tag: 'Expressive' },
  Aoede: { label: 'AOEDE', tag: 'Female · Breezy' },
  Zephyr: { label: 'ZEPHYR', tag: 'Female · Multilingual' },
};

export const ACCENTS: Array<[string, string]> = [
  ['CYAN', '#00d4ff'],
  ['ICE', '#8fe3ff'],
  ['EMERALD', '#00ffa3'],
  ['GOLD', '#ffc233'],
  ['CRIMSON', '#ff3b5c'],
  ['VIOLET', '#a879ff'],
  ['WHITE', '#d8e6ee'],
];

export const DEFAULT_UI_COLOR = '#00d4ff';

export const UI_LOOK_DEFAULTS: LookSettings = {
  panels: 'hud',
  motion: 'full',
  backdrop: 'grid',
  glow: 70,
  glass: 55,
  parallax: true,
  scanlines: true,
  boot: true,
  modules: {
    systems: true,
    windows: true,
    network: true,
    status: true,
    tasks: true,
  },
};

export interface Palette {
  BG: string;
  PANEL: string;
  PANEL2: string;
  BORDER: string;
  BORDER_B: string;
  BORDER_A: string;
  PRI: string;
  PRI_DIM: string;
  PRI_GHO: string;
  ACC: string;
  ACC2: string;
  AMB: string;
  GREEN: string;
  GREEN_D: string;
  RED: string;
  MUTED_C: string;
  TEXT: string;
  TEXT_DIM: string;
  TEXT_MED: string;
  WHITE: string;
  DARK: string;
  BAR_BG: string;
}

export const PALETTE_DEFAULTS: Palette = {
  BG: '#00060a',
  PANEL: '#010d14',
  PANEL2: '#010f18',
  BORDER: '#0d3347',
  BORDER_B: '#1a5c7a',
  BORDER_A: '#0f4060',
  PRI: '#00d4ff',
  PRI_DIM: '#007a99',
  PRI_GHO: '#001f2e',
  ACC: '#ff6b00',
  ACC2: '#ffcc00',
  AMB: '#ffb547',
  GREEN: '#00ff88',
  GREEN_D: '#00aa55',
  RED: '#ff3355',
  MUTED_C: '#ff3366',
  TEXT: '#8ffcff',
  TEXT_DIM: '#3a8a9a',
  TEXT_MED: '#5ab8cc',
  WHITE: '#d8f8ff',
  DARK: '#000d14',
  BAR_BG: '#011520',
};

const HUE_LINKED: Array<keyof Palette> = [
  'BG',
  'PANEL',
  'PANEL2',
  'BORDER',
  'BORDER_B',
  'BORDER_A',
  'PRI',
  'PRI_DIM',
  'PRI_GHO',
  'TEXT',
  'TEXT_DIM',
  'TEXT_MED',
  'WHITE',
  'DARK',
  'BAR_BG',
];

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
    if (h < 0) h += 1;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  let r = 0;
  let g = 0;
  let b = 0;
  switch (i % 6) {
    case 0:
      r = v;
      g = t;
      b = p;
      break;
    case 1:
      r = q;
      g = v;
      b = p;
      break;
    case 2:
      r = p;
      g = v;
      b = t;
      break;
    case 3:
      r = p;
      g = q;
      b = v;
      break;
    case 4:
      r = t;
      g = p;
      b = v;
      break;
    case 5:
      r = v;
      g = p;
      b = q;
      break;
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (x: number) => Math.max(0, Math.min(255, Math.round(x)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

/**
 * Exact port of gui/theme.py apply_ui_accent(accent_hex):
 * Re-derives the whole teal-family palette from the chosen accent colour
 * via HSV hue shift while preserving saturation/brightness ratios.
 */
export function derivePalette(accentHex: string): Palette {
  const out: Palette = { ...PALETTE_DEFAULTS };
  const [r0, g0, b0] = hexToRgb(PALETTE_DEFAULTS.PRI);
  const [baseH] = rgbToHsv(r0, g0, b0);
  const [ar, ag, ab] = hexToRgb(accentHex || DEFAULT_UI_COLOR);
  const [accH, accS] = rgbToHsv(ar, ag, ab);
  const dh = accH - baseH;
  const grey = accS < 0.08;

  for (const key of HUE_LINKED) {
    const [kr, kg, kb] = hexToRgb(PALETTE_DEFAULTS[key]);
    const [h, s, v] = rgbToHsv(kr, kg, kb);
    const ns = grey ? s * 0.15 : s;
    const nh = (((h + dh) % 1) + 1) % 1;
    const [nr, ng, nb] = hsvToRgb(nh, ns, v);
    out[key] = rgbToHex(nr, ng, nb);
  }
  return out;
}

export function syncCssPalette(pal: Palette): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const map: Record<keyof Palette, string> = {
    BG: '--c-bg',
    PANEL: '--c-panel',
    PANEL2: '--c-panel2',
    BORDER: '--c-border',
    BORDER_B: '--c-border-b',
    BORDER_A: '--c-border-a',
    PRI: '--c-pri',
    PRI_DIM: '--c-pri-dim',
    PRI_GHO: '--c-pri-gho',
    ACC: '--c-acc',
    ACC2: '--c-acc2',
    AMB: '--c-amb',
    GREEN: '--c-green',
    GREEN_D: '--c-green-d',
    RED: '--c-red',
    MUTED_C: '--c-muted-c',
    TEXT: '--c-text',
    TEXT_DIM: '--c-text-dim',
    TEXT_MED: '--c-text-med',
    WHITE: '--c-white',
    DARK: '--c-dark',
    BAR_BG: '--c-bar-bg',
  };
  (Object.keys(map) as Array<keyof Palette>).forEach((k) => {
    root.style.setProperty(map[k], pal[k]);
  });
}

export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

export function blendHex(hex: string, alpha: number, baseHex = PALETTE_DEFAULTS.BG): string {
  const [r, g, b] = hexToRgb(hex);
  const [br, bg, bb] = hexToRgb(baseHex);
  const k = Math.max(0, Math.min(1, alpha));
  return rgbToHex(br + (r - br) * k, bg + (g - bg) * k, bb + (b - bb) * k);
}

export function resolvePalColor(pal: Palette, colorOrName?: string): string {
  if (!colorOrName) return pal.PRI;
  if (colorOrName.startsWith('#') || colorOrName.startsWith('rgb')) return colorOrName;
  return (pal as unknown as Record<string, string>)[colorOrName] || pal.PRI;
}
