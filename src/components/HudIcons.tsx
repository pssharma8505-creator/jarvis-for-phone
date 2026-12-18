import React from 'react';
import type { Palette } from '../lib/theme';

export type HudIconKind =
  | 'gear'
  | 'sliders'
  | 'expand'
  | 'mic'
  | 'mic_off'
  | 'stop'
  | 'send'
  | 'plus'
  | 'close'
  | 'look'
  | 'plug'
  | 'chip'
  | 'sound'
  | 'sound_off'
  | 'camera'
  | 'lock'
  | 'comms'
  | 'grid'
  | 'voice';

export const HudIcon: React.FC<{
  kind: HudIconKind;
  size?: number;
  color?: string;
}> = ({ kind, size = 16, color = 'currentColor' }) => {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: color,
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  switch (kind) {
    case 'gear': {
      const pts: string[] = [];
      for (let i = 0; i < 32; i++) {
        const a = ((i * 11.25 - 11.25) * Math.PI) / 180;
        const rad = i % 4 === 1 || i % 4 === 2 ? 9.5 : 6.8;
        pts.push(`${(12 + Math.cos(a) * rad).toFixed(2)},${(12 + Math.sin(a) * rad).toFixed(2)}`);
      }
      return (
        <svg {...common}>
          <polygon points={pts.join(' ')} />
          <circle cx="12" cy="12" r="2.8" />
        </svg>
      );
    }
    case 'sliders':
      return (
        <svg {...common}>
          <line x1="3" y1="6.5" x2="21" y2="6.5" />
          <circle cx="8" cy="6.5" r="2" fill={color} />
          <line x1="3" y1="12" x2="21" y2="12" />
          <circle cx="15.5" cy="12" r="2" fill={color} />
          <line x1="3" y1="17.5" x2="21" y2="17.5" />
          <circle cx="10.5" cy="17.5" r="2" fill={color} />
        </svg>
      );
    case 'expand':
      return (
        <svg {...common}>
          <polyline points="4 9 4 4 9 4" />
          <polyline points="15 4 20 4 20 9" />
          <polyline points="20 15 20 20 15 20" />
          <polyline points="9 20 4 20 4 15" />
        </svg>
      );
    case 'mic':
      return (
        <svg {...common}>
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" />
          <line x1="12" y1="18" x2="12" y2="21" />
        </svg>
      );
    case 'mic_off':
      return (
        <svg {...common}>
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" />
          <line x1="12" y1="18" x2="12" y2="21" />
          <line x1="3.5" y1="3.5" x2="20.5" y2="20.5" />
        </svg>
      );
    case 'stop':
      return (
        <svg {...common}>
          <rect x="6.5" y="6.5" width="11" height="11" />
        </svg>
      );
    case 'send':
      return (
        <svg {...common}>
          <polygon points="5 4 20 12 5 20 8.5 12" />
        </svg>
      );
    case 'plus':
      return (
        <svg {...common}>
          <line x1="5" y1="12" x2="19" y2="12" />
          <line x1="12" y1="5" x2="12" y2="19" />
        </svg>
      );
    case 'close':
      return (
        <svg {...common}>
          <line x1="6" y1="6" x2="18" y2="18" />
          <line x1="18" y1="6" x2="6" y2="18" />
        </svg>
      );
    case 'look':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 4 A8 8 0 0 0 12 20 Z" fill={color} stroke="none" />
        </svg>
      );
    case 'plug':
      return (
        <svg {...common}>
          <rect x="6.5" y="9" width="11" height="7" rx="2" />
          <line x1="9.5" y1="4" x2="9.5" y2="9" />
          <line x1="14.5" y1="4" x2="14.5" y2="9" />
          <line x1="12" y1="16" x2="12" y2="21" />
        </svg>
      );
    case 'chip':
      return (
        <svg {...common}>
          <rect x="6.5" y="6.5" width="11" height="11" />
          <rect x="9.5" y="9.5" width="5" height="5" />
          <line x1="9" y1="3" x2="9" y2="6.5" />
          <line x1="15" y1="3" x2="15" y2="6.5" />
          <line x1="9" y1="17.5" x2="9" y2="21" />
          <line x1="15" y1="17.5" x2="15" y2="21" />
          <line x1="3" y1="9" x2="6.5" y2="9" />
          <line x1="3" y1="15" x2="6.5" y2="15" />
          <line x1="17.5" y1="9" x2="21" y2="9" />
          <line x1="17.5" y1="15" x2="21" y2="15" />
        </svg>
      );
    case 'sound':
      return (
        <svg {...common}>
          <polygon points="4 9.5 8 9.5 13 5 13 19 8 14.5 4 14.5" />
          <path d="M16 8.5a5.5 5.5 0 0 1 0 7" />
        </svg>
      );
    case 'sound_off':
      return (
        <svg {...common}>
          <polygon points="4 9.5 8 9.5 13 5 13 19 8 14.5 4 14.5" />
          <line x1="16" y1="9" x2="21" y2="15" />
          <line x1="21" y1="9" x2="16" y2="15" />
        </svg>
      );
    case 'camera':
      return (
        <svg {...common}>
          <path d="M4 8.5h3l2-2.5h6l2 2.5h3v10H4z" />
          <circle cx="12" cy="13.5" r="3" />
        </svg>
      );
    case 'lock':
      return (
        <svg {...common}>
          <rect x="5.5" y="11" width="13" height="9" rx="1.5" />
          <path d="M8.5 11V7.5a3.5 3.5 0 0 1 7 0V11" />
        </svg>
      );
    case 'comms':
      return (
        <svg {...common}>
          <path d="M4 6.5h16v10H9l-5 4z" />
          <line x1="8" y1="10.5" x2="16" y2="10.5" />
          <line x1="8" y1="13.5" x2="13" y2="13.5" />
        </svg>
      );
    case 'grid':
      return (
        <svg {...common}>
          <rect x="4" y="4" width="6.5" height="6.5" />
          <rect x="13.5" y="4" width="6.5" height="6.5" />
          <rect x="4" y="13.5" width="6.5" height="6.5" />
          <rect x="13.5" y="13.5" width="6.5" height="6.5" />
        </svg>
      );
    case 'voice':
      return (
        <svg {...common}>
          <line x1="4" y1="10" x2="4" y2="14" />
          <line x1="8" y1="6.5" x2="8" y2="17.5" />
          <line x1="12" y1="3.5" x2="12" y2="20.5" />
          <line x1="16" y1="7" x2="16" y2="17" />
          <line x1="20" y1="10" x2="20" y2="14" />
        </svg>
      );
  }
};

export const ArcLogo: React.FC<{ pal: Palette }> = ({ pal }) => {
  const ticks = Array.from({ length: 10 }, (_, i) => {
    const a = ((i * 36 + 90) * Math.PI) / 180;
    return {
      x1: 18 + Math.cos(a) * 7.5,
      y1: 18 + Math.sin(a) * 7.5,
      x2: 18 + Math.cos(a) * 10.5,
      y2: 18 + Math.sin(a) * 10.5,
    };
  });

  return (
    <svg width="36" height="36" viewBox="0 0 36 36" className="shrink-0">
      <defs>
        <radialGradient id="arcLogoGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={pal.PRI} stopOpacity="0.45" />
          <stop offset="100%" stopColor={pal.PRI} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="18" cy="18" r="16" fill="url(#arcLogoGlow)" />
      <circle cx="18" cy="18" r="13" fill="none" stroke={pal.PRI} strokeWidth="1.6" />
      {ticks.map((tk, i) => (
        <line
          key={i}
          x1={tk.x1}
          y1={tk.y1}
          x2={tk.x2}
          y2={tk.y2}
          stroke={pal.PRI}
          strokeOpacity="0.7"
          strokeWidth="2.2"
        />
      ))}
      <circle cx="18" cy="18" r="4" fill={pal.WHITE} stroke={pal.PRI} strokeWidth="1" />
    </svg>
  );
};
