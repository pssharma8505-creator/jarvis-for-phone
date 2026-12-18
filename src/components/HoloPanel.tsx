import React from 'react';
import { withAlpha, type Palette } from '../lib/theme';
import type { LookSettings } from '../lib/types';

interface HoloPanelProps {
  title: string;
  code?: string;
  side?: 'left' | 'right';
  index?: number;
  pal: Palette;
  look: LookSettings;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  panelRef?: React.RefObject<HTMLDivElement | null>;
}

/**
 * Exact visual port of gui/widgets.py HoloPanel (HUD & Classic modes)
 */
export const HoloPanel: React.FC<HoloPanelProps> = ({
  title,
  code,
  side = 'left',
  index = 0,
  pal,
  look,
  headerRight,
  children,
  className = '',
  panelRef,
}) => {
  const isHud = look.panels !== 'classic';
  const isRight = side === 'right';
  const glassFactor = Math.max(0, Math.min(100, look.glass)) / 55;
  const bgOpacity = Math.min(0.92, 0.42 * glassFactor);

  if (!isHud) {
    return (
      <div
        ref={panelRef}
        className={`relative flex flex-col overflow-hidden ${className}`}
        style={{
          background: `linear-gradient(180deg, ${withAlpha(pal.PRI, 0.08)} 0%, ${withAlpha(pal.PRI, 0.035)} 35%, ${withAlpha(pal.PRI, 0.018)} 100%)`,
          border: `1px solid ${withAlpha(pal.PRI, 0.22)}`,
        }}
      >
        {/* Corner brackets */}
        <span className="pointer-events-none absolute top-0 left-0 w-3.5 h-3.5 border-t-2 border-l-2" style={{ borderColor: pal.PRI }} />
        <span className="pointer-events-none absolute top-0 right-0 w-3.5 h-3.5 border-t-2 border-r-2" style={{ borderColor: pal.PRI }} />
        <span className="pointer-events-none absolute bottom-0 left-0 w-3.5 h-3.5 border-b-2 border-l-2" style={{ borderColor: pal.PRI }} />
        <span className="pointer-events-none absolute bottom-0 right-0 w-3.5 h-3.5 border-b-2 border-r-2" style={{ borderColor: pal.PRI }} />

        {look.scanlines && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage: `repeating-linear-gradient(to bottom, ${withAlpha(pal.PRI, 0.035)} 0px, ${withAlpha(pal.PRI, 0.035)} 1px, transparent 1px, transparent 3px)`,
            }}
          />
        )}

        <div className="relative z-10 flex items-center justify-between h-8 px-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="inline-block w-0 h-0 border-y-[4px] border-y-transparent border-l-[5px]"
              style={{ borderLeftColor: pal.PRI }}
            />
            <span
              className="text-[11px] font-semibold tracking-[0.18em] truncate"
              style={{ color: pal.PRI }}
            >
              {title}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {code && (
              <span className="font-hud-mono text-[10px]" style={{ color: pal.AMB }}>
                {code}
              </span>
            )}
            {headerRight}
          </div>
        </div>

        <div
          className="relative z-10 mx-3 h-[1px] shrink-0"
          style={{
            backgroundImage: `repeating-linear-gradient(to right, ${withAlpha(pal.PRI, 0.65)} 0px, ${withAlpha(pal.PRI, 0.65)} 14px, transparent 14px, transparent 18px)`,
          }}
        />
        <div className="relative z-10 flex-1 min-h-0 flex flex-col px-3 py-2.5">{children}</div>
      </div>
    );
  }

  // HUD Mode (Mark LVIII)
  const indexLabel = index > 0 ? String(index).padStart(2, '0') : '';

  return (
    <div
      ref={panelRef}
      className={`relative flex flex-col overflow-hidden group transition-colors ${className}`}
      style={{
        backgroundColor: withAlpha(pal.BG, bgOpacity),
        backgroundImage: isRight
          ? `linear-gradient(270deg, ${withAlpha(pal.PRI, Math.min(0.2, 0.075 * glassFactor))} 0%, ${withAlpha(pal.PRI, Math.min(0.08, 0.012 * glassFactor))} 100%)`
          : `linear-gradient(90deg, ${withAlpha(pal.PRI, Math.min(0.2, 0.075 * glassFactor))} 0%, ${withAlpha(pal.PRI, Math.min(0.08, 0.012 * glassFactor))} 100%)`,
        borderTop: `1px solid ${withAlpha(pal.PRI, 0.16)}`,
        borderBottom: `1px solid ${withAlpha(pal.PRI, 0.16)}`,
      }}
    >
      {/* Scanlines */}
      {look.scanlines && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: `repeating-linear-gradient(to bottom, ${withAlpha(pal.PRI, 0.028)} 0px, ${withAlpha(pal.PRI, 0.028)} 1px, transparent 1px, transparent 3px)`,
          }}
        />
      )}

      {/* Outer edge spine */}
      <div
        className={`pointer-events-none absolute top-0 bottom-0 w-[2px] ${isRight ? 'right-0' : 'left-0'}`}
        style={{ backgroundColor: withAlpha(pal.PRI, 0.72) }}
      />
      {/* Top & bottom outer hooks */}
      <div
        className={`pointer-events-none absolute top-0 h-[1.5px] w-7 ${isRight ? 'right-0' : 'left-0'}`}
        style={{ backgroundColor: pal.PRI }}
      />
      <div
        className={`pointer-events-none absolute bottom-0 h-[1.5px] w-5 ${isRight ? 'right-0' : 'left-0'}`}
        style={{ backgroundColor: withAlpha(pal.PRI, 0.65) }}
      />

      {/* Inner edge subtle brackets */}
      <div
        className={`pointer-events-none absolute top-1.5 w-2.5 h-2.5 border-t ${isRight ? 'left-1.5 border-l' : 'right-1.5 border-r'}`}
        style={{ borderColor: withAlpha(pal.PRI, 0.45) }}
      />
      <div
        className={`pointer-events-none absolute bottom-1.5 w-2.5 h-2.5 border-b ${isRight ? 'left-1.5 border-l' : 'right-1.5 border-r'}`}
        style={{ borderColor: withAlpha(pal.PRI, 0.45) }}
      />

      {/* Header */}
      <div
        className={`relative z-10 flex items-center h-[30px] shrink-0 ${
          isRight ? 'flex-row-reverse pr-0 pl-2.5' : 'pl-0 pr-2.5'
        }`}
      >
        {indexLabel && (
          <div
            className="flex items-center justify-center h-4 px-2 font-hud-mono text-[9px] font-bold shrink-0"
            style={{
              backgroundColor: withAlpha(pal.PRI, 0.9),
              color: pal.BG,
              clipPath: isRight
                ? 'polygon(6px 0%, 100% 0%, 100% 100%, 0% 100%)'
                : 'polygon(0% 0%, 100% 0%, calc(100% - 6px) 100%, 0% 100%)',
              minWidth: 34,
            }}
          >
            {indexLabel}
          </div>
        )}
        <span
          className={`text-[11px] font-semibold tracking-[0.2em] truncate ${
            isRight ? 'mr-2.5 text-right' : 'ml-2.5 text-left'
          }`}
          style={{ color: pal.WHITE }}
        >
          {title}
        </span>

        <div className="flex-1" />

        <div className="flex items-center gap-1.5 shrink-0">
          {code && (
            <span className="font-hud-mono text-[10px]" style={{ color: pal.AMB }}>
              {code}
            </span>
          )}
          {headerRight}
        </div>
      </div>

      {/* Header underline with connector dot on inner edge */}
      <div className="relative z-10 h-[1px] shrink-0 mx-1" style={{ backgroundColor: withAlpha(pal.PRI, 0.34) }}>
        <span
          className={`absolute top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full ${
            isRight ? 'left-0' : 'right-0'
          }`}
          style={{ backgroundColor: pal.PRI, boxShadow: `0 0 6px ${pal.PRI}` }}
        />
      </div>

      {/* Body */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col px-3 py-2">{children}</div>
    </div>
  );
};

/**
 * Mark 58 FrameDecor wrapper for floating overlays/popups
 */
export const FrameDecorBox: React.FC<{
  pal: Palette;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}> = ({ pal, children, className = '', style }) => {
  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{
        backgroundColor: withAlpha(pal.BG, 0.96),
        border: `1px solid ${withAlpha(pal.PRI, 0.32)}`,
        boxShadow: `0 18px 60px rgba(0,0,0,0.85), 0 0 28px ${withAlpha(pal.PRI, 0.14)}`,
        ...style,
      }}
    >
      {/* Scanlines */}
      <div
        className="pointer-events-none absolute inset-0 z-20"
        style={{
          backgroundImage: `repeating-linear-gradient(to bottom, ${withAlpha(pal.PRI, 0.03)} 0px, ${withAlpha(pal.PRI, 0.03)} 1px, transparent 1px, transparent 3px)`,
        }}
      />
      {/* Top glowing rule */}
      <div
        className="pointer-events-none absolute top-0 left-[25%] right-[25%] h-[1.5px] z-20"
        style={{
          background: `linear-gradient(90deg, transparent, ${withAlpha(pal.PRI, 0.85)}, transparent)`,
        }}
      />
      {/* Corner brackets */}
      <span className="pointer-events-none absolute top-0 left-0 w-5 h-5 border-t-2 border-l-2 z-20" style={{ borderColor: pal.PRI }} />
      <span className="pointer-events-none absolute top-0 right-0 w-5 h-5 border-t-2 border-r-2 z-20" style={{ borderColor: pal.PRI }} />
      <span className="pointer-events-none absolute bottom-0 left-0 w-5 h-5 border-b-2 border-l-2 z-20" style={{ borderColor: pal.PRI }} />
      <span className="pointer-events-none absolute bottom-0 right-0 w-5 h-5 border-b-2 border-r-2 z-20" style={{ borderColor: pal.PRI }} />

      <div className="relative z-10 h-full flex flex-col">{children}</div>
    </div>
  );
};
