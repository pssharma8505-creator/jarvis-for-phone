import React from 'react';
import { APP_PROTOCOL, withAlpha, type Palette } from '../lib/theme';
import { HudIcon, type HudIconKind } from './HudIcons';

interface DockButtonProps {
  kind: HudIconKind;
  label: string;
  active?: boolean;
  onClick: () => void;
  pal: Palette;
  title?: string;
}

const DockButton: React.FC<DockButtonProps> = ({ kind, label, active, onClick, pal, title }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="group relative flex flex-col items-center justify-start w-[66px] h-[52px] pt-[2px] cursor-pointer focus:outline-none"
    >
      <div className="relative flex items-center justify-center w-[34px] h-[34px]">
        {/* Radial hover/active glow */}
        <span
          className="absolute inset-[-3px] rounded-full transition-opacity duration-150"
          style={{
            background: `radial-gradient(circle, ${withAlpha(pal.PRI, active ? 0.34 : 0.22)} 0%, transparent 70%)`,
            opacity: active ? 1 : 0.35,
          }}
        />
        {/* Dual lit outer arcs */}
        <svg className="absolute inset-[-2px] w-[38px] h-[38px] pointer-events-none" viewBox="0 0 38 38">
          <circle
            cx="19"
            cy="19"
            r="15.5"
            fill={withAlpha(pal.BG, 0.65)}
            stroke={withAlpha(pal.PRI, active ? 0.95 : 0.42)}
            strokeWidth="1.2"
          />
          <path
            d="M 30.8 8.7 A 18.5 18.5 0 0 1 35.8 18.5"
            fill="none"
            stroke={withAlpha(pal.PRI, active ? 1 : 0.75)}
            strokeWidth="2.2"
          />
          <path
            d="M 7.2 29.3 A 18.5 18.5 0 0 1 2.2 19.5"
            fill="none"
            stroke={withAlpha(pal.PRI, active ? 1 : 0.75)}
            strokeWidth="2.2"
          />
        </svg>
        <span className="relative z-10 transition-colors">
          <HudIcon kind={kind} size={15} color={active ? pal.WHITE : pal.PRI} />
        </span>
      </div>
      <span
        className="mt-[2px] text-[8px] font-semibold tracking-[0.14em] transition-colors group-hover:brightness-125"
        style={{ color: active ? pal.WHITE : withAlpha(pal.PRI, 0.78) }}
      >
        {label}
      </span>
    </button>
  );
};

export type MobileHudTab = 'core' | 'comms' | 'systems';

export const Dock: React.FC<{
  pal: Palette;
  engineLabel: string;
  muted: boolean;
  setupOpen: boolean;
  controlsOpen: boolean;
  mobileTab: MobileHudTab;
  onSelectMobileTab: (tab: MobileHudTab) => void;
  onToggleSetup: () => void;
  onToggleControls: () => void;
  onOpenVoicePicker: () => void;
  onOpenAppearance: () => void;
  onOpenPlugins: () => void;
  onOpenMemory: () => void;
  onToggleFullscreen: () => void;
}> = ({
  pal,
  engineLabel,
  muted,
  setupOpen,
  controlsOpen,
  mobileTab,
  onSelectMobileTab,
  onToggleSetup,
  onToggleControls,
  onOpenVoicePicker,
  onOpenAppearance,
  onOpenPlugins,
  onOpenMemory,
  onToggleFullscreen,
}) => {
  return (
    <footer className="relative shrink-0 select-none z-20">
      {/* Mobile Bottom Navigation Bar (< lg) — 58px max sticky thumb zone */}
      <div
        className="lg:hidden grid grid-cols-5 items-center h-[58px] pb-safe px-1 backdrop-blur-md"
        style={{
          backgroundColor: withAlpha(pal.PANEL, 0.94),
          borderTop: `1px solid ${withAlpha(pal.PRI, 0.4)}`,
        }}
      >
        {(
          [
            {
              id: 'core',
              label: 'CORE',
              kind: 'look' as HudIconKind,
              active: mobileTab === 'core' && !setupOpen && !controlsOpen,
              onClick: () => onSelectMobileTab('core'),
            },
            {
              id: 'comms',
              label: 'COMMS',
              kind: 'comms' as HudIconKind,
              active: mobileTab === 'comms' && !setupOpen && !controlsOpen,
              onClick: () => onSelectMobileTab('comms'),
            },
            {
              id: 'systems',
              label: 'SYSTEMS',
              kind: 'grid' as HudIconKind,
              active: mobileTab === 'systems' && !setupOpen && !controlsOpen,
              onClick: () => onSelectMobileTab('systems'),
            },
            {
              id: 'controls',
              label: 'CONTROLS',
              kind: 'sliders' as HudIconKind,
              active: controlsOpen,
              onClick: onToggleControls,
            },
            {
              id: 'setup',
              label: 'SETUP',
              kind: 'gear' as HudIconKind,
              active: setupOpen,
              onClick: onToggleSetup,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={tab.onClick}
            className="min-h-[46px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors relative"
            style={{
              color: tab.active ? pal.WHITE : withAlpha(pal.PRI, 0.72),
              backgroundColor: tab.active ? withAlpha(pal.PRI, 0.14) : 'transparent',
            }}
          >
            {tab.active && (
              <span
                className="absolute top-0 left-3 right-3 h-[2px]"
                style={{ backgroundColor: pal.PRI }}
              />
            )}
            <HudIcon kind={tab.kind} size={18} color={tab.active ? pal.WHITE : pal.PRI} />
            <span className="text-[9px] font-semibold tracking-[0.12em] whitespace-nowrap">
              {tab.label}
            </span>
          </button>
        ))}
      </div>

      {/* Desktop HUD Dock (>= lg) */}
      <div className="hidden lg:flex relative h-[62px] items-end justify-between px-4 pb-1.5">
        {/* Top hairline rule rising over center plate */}
        <svg
          className="pointer-events-none absolute inset-0 w-full h-full"
          preserveAspectRatio="none"
          viewBox="0 0 1200 62"
        >
          <defs>
            <linearGradient id="dockPlate" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={pal.PRI} stopOpacity="0.1" />
              <stop offset="100%" stopColor={pal.PRI} stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="dockRule" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={pal.PRI} stopOpacity="0.05" />
              <stop offset="50%" stopColor={pal.PRI} stopOpacity="0.55" />
              <stop offset="100%" stopColor={pal.PRI} stopOpacity="0.05" />
            </linearGradient>
          </defs>
          <polygon points="365,16 385,3 815,3 835,16 835,62 365,62" fill="url(#dockPlate)" />
          <polyline
            points="0,16 365,16 385,3 815,3 835,16 1200,16"
            fill="none"
            stroke="url(#dockRule)"
            strokeWidth="1.1"
          />
          <line x1="393" y1="3" x2="433" y2="3" stroke={pal.PRI} strokeWidth="2" />
          <line x1="767" y1="3" x2="807" y2="3" stroke={pal.PRI} strokeWidth="2" />
        </svg>

        {/* Left status dots */}
        <div className="relative z-10 flex items-center gap-6 h-[40px] text-[9px] font-semibold tracking-[0.14em]">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: pal.GREEN }} />
            <span style={{ color: pal.TEXT_MED }}>ENGINE · {engineLabel}</span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: muted ? pal.MUTED_C : pal.GREEN }}
            />
            <span style={{ color: pal.TEXT_MED }}>{muted ? 'MIC · MUTED' : 'MIC · LIVE'}</span>
          </div>
          <div className="hidden xl:flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: pal.PRI }} />
            <span style={{ color: pal.TEXT_MED }}>PROTOCOL · {APP_PROTOCOL}</span>
          </div>
        </div>

        {/* Center round DockButtons */}
        <div className="relative z-10 mx-auto flex items-center gap-0.5 pt-1">
          <DockButton
            kind="gear"
            label="SETUP"
            active={setupOpen}
            onClick={onToggleSetup}
            pal={pal}
            title="Setup — things you set once"
          />
          <DockButton
            kind="sliders"
            label="CONTROLS"
            active={controlsOpen}
            onClick={onToggleControls}
            pal={pal}
            title="Controls — the everyday switches"
          />
          <DockButton
            kind="voice"
            label="VOICE"
            onClick={onOpenVoicePicker}
            pal={pal}
            title="Change AI Voice"
          />
          <DockButton
            kind="look"
            label="LOOK"
            onClick={onOpenAppearance}
            pal={pal}
            title="Appearance — colour, centre, panels, motion"
          />
          <DockButton
            kind="plug"
            label="PLUGINS"
            onClick={onOpenPlugins}
            pal={pal}
            title="Plugins"
          />
          <DockButton
            kind="chip"
            label="MEMORY"
            onClick={onOpenMemory}
            pal={pal}
            title="What the assistant remembers"
          />
          <DockButton
            kind="expand"
            label="SCREEN"
            onClick={onToggleFullscreen}
            pal={pal}
            title="Fullscreen [F11]"
          />
        </div>

        {/* Right keyboard shortcut hint */}
        <div
          className="relative z-10 flex items-center justify-end h-[40px] text-[9px] font-semibold tracking-[0.13em]"
          style={{ color: pal.TEXT_DIM }}
        >
          F4 MUTE &nbsp;·&nbsp; F11 FULLSCREEN &nbsp;·&nbsp; ESC INTERRUPT
        </div>
      </div>
    </footer>
  );
};
