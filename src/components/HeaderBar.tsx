import React, { useEffect, useState } from 'react';
import { APP_VERSION, resolvePalColor, withAlpha, type Palette } from '../lib/theme';
import type { AssistantState, LookSettings, VoiceName } from '../lib/types';
import { PWAInstallButton } from '../lib/usePWA';
import { ArcLogo, HudIcon } from './HudIcons';

const STATE_COLOR_KEY: Record<string, keyof Palette> = {
  LISTENING: 'GREEN',
  SPEAKING: 'ACC',
  THINKING: 'ACC2',
  PROCESSING: 'ACC2',
  MUTED: 'MUTED_C',
};

export const HeaderBar: React.FC<{
  assistantName: string;
  state: AssistantState;
  muted: boolean;
  voiceName: VoiceName;
  onOpenVoicePicker: () => void;
  pal: Palette;
  look: LookSettings;
}> = ({ assistantName, state, muted, voiceName, onOpenVoicePicker, pal, look }) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const display = (assistantName || 'J.A.R.V.I.S').toUpperCase();
  const effectiveState = muted ? 'MUTED' : state;
  const stateCol = resolvePalColor(pal, STATE_COLOR_KEY[effectiveState] || 'PRI');
  const timeStr = now.toLocaleTimeString('en-GB', { hour12: false });
  const shortTimeStr = now.toLocaleTimeString('en-GB', { hour12: false, hour: '2-digit', minute: '2-digit' });
  const dateStr = now.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const isHud = look.panels !== 'classic';

  return (
    <header className="relative pt-safe h-[50px] lg:h-[58px] shrink-0 flex items-center justify-between px-3 lg:px-4 select-none z-20 gap-2">
      {/* Contoured HUD Header Background SVG (desktop & classic bar on mobile) */}
      {isHud ? (
        <>
          <svg
            className="hidden lg:block pointer-events-none absolute inset-0 w-full h-full"
            preserveAspectRatio="none"
            viewBox="0 0 1200 58"
          >
            <defs>
              <linearGradient id="hdrFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={pal.PRI} stopOpacity="0" />
                <stop offset="100%" stopColor={pal.PRI} stopOpacity="0.09" />
              </linearGradient>
              <linearGradient id="hdrRule" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor={pal.PRI} stopOpacity="0.06" />
                <stop offset="50%" stopColor={pal.PRI} stopOpacity="0.6" />
                <stop offset="100%" stopColor={pal.PRI} stopOpacity="0.06" />
              </linearGradient>
            </defs>
            <polygon points="428,0 772,0 772,46 750,56.5 450,56.5 428,46" fill="url(#hdrFill)" />
            <polyline
              points="0,46 428,46 450,56.5 750,56.5 772,46 1200,46"
              fill="none"
              stroke="url(#hdrRule)"
              strokeWidth="1.2"
            />
            <line x1="460" y1="56.5" x2="510" y2="56.5" stroke={pal.PRI} strokeWidth="2" />
            <line x1="690" y1="56.5" x2="740" y2="56.5" stroke={pal.PRI} strokeWidth="2" />
            {[-1, 1].map((side) =>
              Array.from({ length: 10 }, (_, k) => {
                const x = 600 + side * (190 + k * 7);
                const h = k % 5 === 0 ? 5 : 2.5;
                return (
                  <line
                    key={`${side}-${k}`}
                    x1={x}
                    y1={46}
                    x2={x}
                    y2={46 - h}
                    stroke={withAlpha(pal.PRI, 0.35)}
                    strokeWidth="1"
                  />
                );
              })
            )}
          </svg>
          <div
            className="lg:hidden pointer-events-none absolute inset-0"
            style={{
              background: `linear-gradient(180deg, ${withAlpha(pal.PRI, 0.08)} 0%, ${pal.BG} 100%)`,
              borderBottom: `1px solid ${withAlpha(pal.PRI, 0.38)}`,
            }}
          />
        </>
      ) : (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `linear-gradient(180deg, ${withAlpha(pal.PRI, 0.06)} 0%, ${pal.BG} 100%)`,
            borderBottom: `1px solid ${withAlpha(pal.PRI, 0.35)}`,
          }}
        />
      )}

      {/* Left: Logo + Assistant Identity */}
      <div className="relative z-10 flex items-center gap-2 lg:gap-3 min-w-0">
        <ArcLogo pal={pal} />
        <div className="flex flex-col leading-tight min-w-0">
          <span
            className="text-[15px] lg:text-[19px] font-light tracking-[0.16em] lg:tracking-[0.2em] truncate"
            style={{ color: pal.WHITE }}
            title={
              display.replace(/\./g, '') === 'JARVIS'
                ? 'Just A Rather Very Intelligent System'
                : 'Personal AI Assistant'
            }
          >
            {display}
          </span>
          <span
            className="hidden sm:block text-[8.5px] lg:text-[9px] font-semibold tracking-[0.2em] truncate"
            style={{ color: pal.PRI_DIM }}
          >
            {APP_VERSION} &nbsp;·&nbsp; PERSONAL AI SYSTEM
          </span>
        </div>
      </div>

      {/* Center: StateChip */}
      <div
        className="relative z-10 flex items-center gap-2 lg:gap-3 w-auto max-w-[140px] lg:w-[220px] lg:max-w-none h-[30px] lg:h-[34px] px-2.5 lg:px-4 shrink-0"
        style={{
          backgroundColor: withAlpha(stateCol, 0.08),
          borderLeft: `1.5px solid ${withAlpha(stateCol, 0.85)}`,
          borderRight: `1.5px solid ${withAlpha(stateCol, 0.85)}`,
        }}
      >
        <span className="pointer-events-none absolute top-0 left-0 w-2 h-[1.5px]" style={{ backgroundColor: stateCol }} />
        <span className="pointer-events-none absolute bottom-0 left-0 w-2 h-[1.5px]" style={{ backgroundColor: stateCol }} />
        <span className="pointer-events-none absolute top-0 right-0 w-2 h-[1.5px]" style={{ backgroundColor: stateCol }} />
        <span className="pointer-events-none absolute bottom-0 right-0 w-2 h-[1.5px]" style={{ backgroundColor: stateCol }} />

        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{
            backgroundColor: stateCol,
            boxShadow: `0 0 10px ${stateCol}`,
          }}
        />
        <span
          className="text-[10.5px] lg:text-[12px] font-semibold tracking-[0.16em] lg:tracking-[0.22em] truncate"
          style={{ color: stateCol }}
        >
          {effectiveState}
        </span>
      </div>

      {/* Right: Mobile Voice Switcher + Install CTA + Digital Clock & Date */}
      <div className="relative z-10 flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenVoicePicker}
          aria-label={`Change AI Voice (${voiceName})`}
          title={`Change AI Voice (${voiceName})`}
          className="lg:hidden min-w-[40px] h-[36px] px-2 flex items-center justify-center gap-1 cursor-pointer transition-colors"
          style={{
            backgroundColor: withAlpha(pal.PRI, 0.1),
            border: `1px solid ${withAlpha(pal.PRI, 0.45)}`,
            color: pal.PRI,
          }}
        >
          <HudIcon kind="voice" size={16} color={pal.PRI} />
          <span className="hidden xs:inline text-[9px] font-bold tracking-[0.12em]">
            {voiceName.toUpperCase()}
          </span>
        </button>
        <div className="lg:hidden">
          <PWAInstallButton pal={pal} compact />
        </div>
        <div className="hidden sm:flex flex-col items-end leading-tight">
          <span
            className="font-hud-mono text-[16px] lg:text-[22px] font-light tracking-[0.06em] tabular-nums"
            style={{ color: pal.WHITE }}
          >
            <span className="lg:hidden">{shortTimeStr}</span>
            <span className="hidden lg:inline">{timeStr}</span>
          </span>
          <span
            className="hidden lg:block text-[9px] font-semibold tracking-[0.16em]"
            style={{ color: pal.PRI_DIM }}
          >
            {dateStr}
          </span>
        </div>
      </div>
    </header>
  );
};
