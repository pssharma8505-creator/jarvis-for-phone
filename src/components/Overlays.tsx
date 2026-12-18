import React, { useEffect, useRef, useState } from 'react';
import {
  ACCENTS,
  AVAILABLE_VOICES,
  DEFAULT_UI_COLOR,
  UI_LOOK_DEFAULTS,
  VOICE_META,
  blendHex,
  withAlpha,
  type Palette,
} from '../lib/theme';
import type {
  ActiveOverlay,
  AssistantConfig,
  BackdropMode,
  HudStyle,
  LookSettings,
  MemoryItem,
  MotionMode,
  PanelsMode,
  PluginItem,
  RemotePairingInfo,
  VoiceName,
} from '../lib/types';
import { FrameDecorBox } from './HoloPanel';

const OverlayShell: React.FC<{
  pal: Palette;
  title: string;
  subtitle?: string;
  width?: number;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ pal, title, subtitle, width = 460, onClose, children }) => (
  <div
    className="fixed inset-0 z-40 flex items-center justify-center p-4"
    style={{ backgroundColor: 'rgba(0, 4, 8, 0.72)' }}
    onClick={onClose}
  >
    <div onClick={(e) => e.stopPropagation()} style={{ width, maxWidth: '94vw', maxHeight: '88vh' }} className="flex flex-col">
      <FrameDecorBox pal={pal} className="flex flex-col max-h-[86vh]">
        <div
          className="flex items-center justify-between px-4 py-3 shrink-0"
          style={{ borderBottom: `1px solid ${pal.BORDER}`, backgroundColor: withAlpha(pal.PRI, 0.06) }}
        >
          <div className="min-w-0">
            <div className="text-[12px] font-bold tracking-[0.22em] truncate" style={{ color: pal.WHITE }}>
              {title}
            </div>
            {subtitle && (
              <div className="text-[9.5px] tracking-[0.14em] truncate" style={{ color: pal.TEXT_DIM }}>
                {subtitle}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center text-[12px] font-bold cursor-pointer hover:brightness-125"
            style={{ color: pal.PRI, border: `1px solid ${pal.BORDER}` }}
          >
            ✕
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto hud-scroll p-4">{children}</div>
      </FrameDecorBox>
    </div>
  </div>
);

const SegmentedGroup: React.FC<{
  pal: Palette;
  options: Array<{ value: string; label: string }>;
  value: string;
  onChange: (val: string) => void;
}> = ({ pal, options, value, onChange }) => (
  <div className="flex flex-wrap gap-1.5">
    {options.map((opt) => {
      const active = opt.value === value;
      return (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className="px-2.5 py-1.5 text-[10px] font-semibold tracking-[0.12em] cursor-pointer transition-colors"
          style={{
            backgroundColor: active ? withAlpha(pal.PRI, 0.18) : pal.PANEL2,
            color: active ? pal.WHITE : pal.TEXT_MED,
            border: `1px solid ${active ? pal.PRI : pal.BORDER}`,
          }}
        >
          {opt.label}
        </button>
      );
    })}
  </div>
);

const ToggleChip: React.FC<{
  pal: Palette;
  label: string;
  checked: boolean;
  onToggle: () => void;
}> = ({ pal, label, checked, onToggle }) => (
  <button
    type="button"
    onClick={onToggle}
    className="flex items-center justify-between px-2.5 py-1.5 text-[10px] font-semibold tracking-[0.12em] cursor-pointer transition-colors"
    style={{
      backgroundColor: checked ? withAlpha(pal.PRI, 0.12) : pal.PANEL,
      color: checked ? pal.WHITE : pal.TEXT_DIM,
      border: `1px solid ${checked ? pal.PRI : pal.BORDER}`,
    }}
  >
    <span>{label}</span>
    <span className="ml-2 font-hud-mono text-[9px]" style={{ color: checked ? pal.GREEN : pal.TEXT_DIM }}>
      {checked ? 'ON' : 'OFF'}
    </span>
  </button>
);

/**
 * Interactive Circular Colour Picker (port of gui/overlays.py HueWheel)
 */
const HueWheel: React.FC<{
  value: string;
  borderColor: string;
  onPick: (hex: string) => void;
}> = ({ value, borderColor, onPick }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const draggingRef = useRef(false);

  const hexToHue = (hex: string): number => {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2) || '00', 16) / 255;
    const g = parseInt(clean.slice(2, 4) || 'd4', 16) / 255;
    const b = parseInt(clean.slice(4, 6) || 'ff', 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    if (d === 0) return 0.53;
    let h = 0;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
    return h < 0 ? h + 1 : h;
  };

  const hueToHex = (hue: number): string => {
    const i = Math.floor(hue * 6);
    const f = hue * 6 - i;
    const q = 1 - f;
    const t = f;
    let r = 0,
      g = 0,
      b = 0;
    switch (i % 6) {
      case 0:
        r = 1;
        g = t;
        break;
      case 1:
        r = q;
        g = 1;
        break;
      case 2:
        g = 1;
        b = t;
        break;
      case 3:
        g = q;
        b = 1;
        break;
      case 4:
        r = t;
        b = 1;
        break;
      case 5:
        r = 1;
        b = q;
        break;
    }
    return (
      '#' +
      [r, g, b]
        .map((v) => Math.round(v * 255).toString(16).padStart(2, '0'))
        .join('')
    );
  };

  const hue = hexToHue(value);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const S = 148;
    const cx = S / 2;
    const cy = S / 2;
    const R = S / 2 - 12;
    ctx.clearRect(0, 0, S, S);

    // Draw hue ring
    for (let deg = 0; deg < 360; deg += 2) {
      const a0 = ((-deg - 2.5) * Math.PI) / 180;
      const a1 = ((-deg + 0.5) * Math.PI) / 180;
      ctx.beginPath();
      ctx.arc(cx, cy, R, a0, a1);
      ctx.strokeStyle = `hsl(${deg}, 100%, 50%)`;
      ctx.lineWidth = 16;
      ctx.stroke();
    }

    // Center preview circle
    ctx.beginPath();
    ctx.arc(cx, cy, 32, 0, Math.PI * 2);
    ctx.fillStyle = value;
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Handle dot
    const ang = hue * Math.PI * 2;
    const hx = cx + R * Math.cos(ang);
    const hy = cy - R * Math.sin(ang);
    ctx.beginPath();
    ctx.arc(hx, hy, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#00060a';
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [borderColor, hue, value]);

  const pickAt = (clientX: number, clientY: number, el: HTMLCanvasElement) => {
    const rect = el.getBoundingClientRect();
    const dx = clientX - rect.left - rect.width / 2;
    const dy = rect.height / 2 - (clientY - rect.top);
    const ang = Math.atan2(dy, dx);
    const norm = ((ang / (2 * Math.PI)) % 1 + 1) % 1;
    onPick(hueToHex(norm));
  };

  return (
    <canvas
      ref={canvasRef}
      width={148}
      height={148}
      className="cursor-pointer select-none mx-auto touch-none"
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        pickAt(e.clientX, e.clientY, e.currentTarget);
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) pickAt(e.clientX, e.clientY, e.currentTarget);
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        e.currentTarget.releasePointerCapture?.(e.pointerId);
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
    />
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// 1. APPEARANCE OVERLAY (gui/look.py)
// ══════════════════════════════════════════════════════════════════════════════
export const AppearanceOverlay: React.FC<{
  pal: Palette;
  config: AssistantConfig;
  onUpdateConfig: (patch: Partial<AssistantConfig>) => void;
  onUpdateLook: (patch: Partial<LookSettings>) => void;
  onClose: () => void;
}> = ({ pal, config, onUpdateConfig, onUpdateLook, onClose }) => {
  const { look } = config;

  const setModule = (k: keyof LookSettings['modules']) => {
    onUpdateLook({
      modules: { ...look.modules, [k]: !look.modules[k] },
    });
  };

  return (
    <OverlayShell
      pal={pal}
      title="APPEARANCE"
      subtitle="CENTRE · ACCENT · PANELS · MOTION"
      width={500}
      onClose={onClose}
    >
      <div className="flex flex-col gap-4">
        <div>
          <div className="text-[10px] font-semibold tracking-[0.16em] mb-1.5" style={{ color: pal.TEXT_DIM }}>
            CENTREPIECE
          </div>
          <SegmentedGroup
            pal={pal}
            value={config.hudStyle}
            onChange={(v) => onUpdateConfig({ hudStyle: v as HudStyle })}
            options={[
              { value: 'pulse', label: 'PULSE CORE' },
              { value: 'deck', label: 'ARC DECK' },
              { value: 'core', label: '3D REACTOR' },
              { value: 'face', label: '3D FACE' },
            ]}
          />
        </div>

        <div>
          <div className="text-[10px] font-semibold tracking-[0.16em] mb-1.5" style={{ color: pal.TEXT_DIM }}>
            HUD COLOUR
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {ACCENTS.map(([name, hex]) => {
              const active = config.accentColor.toLowerCase() === hex.toLowerCase();
              return (
                <button
                  key={name}
                  type="button"
                  title={name}
                  onClick={() => onUpdateConfig({ accentColor: hex })}
                  className="flex items-center gap-1.5 px-2 py-1 text-[9.5px] font-semibold tracking-[0.12em] cursor-pointer"
                  style={{
                    backgroundColor: active ? withAlpha(hex, 0.2) : pal.PANEL2,
                    color: active ? pal.WHITE : pal.TEXT_MED,
                    border: `1px solid ${active ? hex : pal.BORDER}`,
                  }}
                >
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: hex }} />
                  <span>{name}</span>
                </button>
              );
            })}
            <label
              className="flex items-center gap-1.5 px-2 py-1 text-[9.5px] font-semibold tracking-[0.12em] cursor-pointer"
              style={{ backgroundColor: pal.PANEL2, color: pal.TEXT_MED, border: `1px solid ${pal.BORDER}` }}
            >
              <input
                type="color"
                value={config.accentColor}
                onChange={(e) => onUpdateConfig({ accentColor: e.target.value })}
                className="w-4 h-4 bg-transparent border-0 cursor-pointer"
              />
              <span>CUSTOM</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="text-[10px] font-semibold tracking-[0.16em] mb-1.5" style={{ color: pal.TEXT_DIM }}>
              PANEL STYLE
            </div>
            <SegmentedGroup
              pal={pal}
              value={look.panels}
              onChange={(v) => onUpdateLook({ panels: v as PanelsMode })}
              options={[
                { value: 'hud', label: 'HUD' },
                { value: 'classic', label: 'CLASSIC' },
              ]}
            />
          </div>
          <div>
            <div className="text-[10px] font-semibold tracking-[0.16em] mb-1.5" style={{ color: pal.TEXT_DIM }}>
              MOTION
            </div>
            <SegmentedGroup
              pal={pal}
              value={look.motion}
              onChange={(v) => onUpdateLook({ motion: v as MotionMode })}
              options={[
                { value: 'full', label: 'FULL' },
                { value: 'calm', label: 'CALM' },
                { value: 'off', label: 'STILL' },
              ]}
            />
          </div>
        </div>

        <div>
          <div className="text-[10px] font-semibold tracking-[0.16em] mb-1.5" style={{ color: pal.TEXT_DIM }}>
            BACKDROP
          </div>
          <SegmentedGroup
            pal={pal}
            value={look.backdrop}
            onChange={(v) => onUpdateLook({ backdrop: v as BackdropMode })}
            options={[
              { value: 'grid', label: 'GRID' },
              { value: 'hex', label: 'HEX' },
              { value: 'stars', label: 'STARS' },
              { value: 'plain', label: 'PLAIN' },
            ]}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="flex justify-between text-[10px] font-semibold tracking-[0.14em] mb-1" style={{ color: pal.TEXT_DIM }}>
              <span>GLOW INTENSITY</span>
              <span className="font-hud-mono" style={{ color: pal.PRI }}>
                {look.glow}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={look.glow}
              onChange={(e) => onUpdateLook({ glow: Number(e.target.value) })}
              className="w-full hud-slider"
            />
          </div>
          <div>
            <div className="flex justify-between text-[10px] font-semibold tracking-[0.14em] mb-1" style={{ color: pal.TEXT_DIM }}>
              <span>PANEL GLASS</span>
              <span className="font-hud-mono" style={{ color: pal.PRI }}>
                {look.glass}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={look.glass}
              onChange={(e) => onUpdateLook({ glass: Number(e.target.value) })}
              className="w-full hud-slider"
            />
          </div>
        </div>

        <div>
          <div className="text-[10px] font-semibold tracking-[0.16em] mb-1.5" style={{ color: pal.TEXT_DIM }}>
            EFFECTS
          </div>
          <div className="grid grid-cols-3 gap-2">
            <ToggleChip
              pal={pal}
              label="PARALLAX"
              checked={look.parallax}
              onToggle={() => onUpdateLook({ parallax: !look.parallax })}
            />
            <ToggleChip
              pal={pal}
              label="SCANLINES"
              checked={look.scanlines}
              onToggle={() => onUpdateLook({ scanlines: !look.scanlines })}
            />
            <ToggleChip
              pal={pal}
              label="START-UP"
              checked={look.boot}
              onToggle={() => onUpdateLook({ boot: !look.boot })}
            />
          </div>
        </div>

        <div>
          <div className="text-[10px] font-semibold tracking-[0.16em] mb-1.5" style={{ color: pal.TEXT_DIM }}>
            PANELS SHOWN
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <ToggleChip pal={pal} label="SYSTEMS" checked={look.modules.systems} onToggle={() => setModule('systems')} />
            <ToggleChip pal={pal} label="DECK MODULES" checked={look.modules.windows} onToggle={() => setModule('windows')} />
            <ToggleChip pal={pal} label="NETWORK" checked={look.modules.network} onToggle={() => setModule('network')} />
            <ToggleChip pal={pal} label="STATUS" checked={look.modules.status} onToggle={() => setModule('status')} />
            <ToggleChip pal={pal} label="TASKS" checked={look.modules.tasks} onToggle={() => setModule('tasks')} />
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t" style={{ borderColor: pal.BORDER }}>
          <button
            type="button"
            onClick={() => {
              onUpdateConfig({ accentColor: DEFAULT_UI_COLOR, hudStyle: 'pulse' });
              onUpdateLook(UI_LOOK_DEFAULTS);
            }}
            className="px-3 py-1.5 text-[10px] font-semibold tracking-[0.14em] cursor-pointer"
            style={{ backgroundColor: pal.PANEL2, color: pal.TEXT_MED, border: `1px solid ${pal.BORDER}` }}
          >
            RESET TO DEFAULT
          </button>
        </div>
      </div>
    </OverlayShell>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// 2. CUSTOMISE ASSISTANT OVERLAY (gui/overlays.py CustomizeOverlay)
// ══════════════════════════════════════════════════════════════════════════════
export const CustomizeOverlay: React.FC<{
  pal: Palette;
  config: AssistantConfig;
  onTestVoice?: (voice: VoiceName) => void;
  onSave: (patch: Partial<AssistantConfig>) => void;
  onClose: () => void;
}> = ({ pal, config, onTestVoice, onSave, onClose }) => {
  const [name, setName] = useState(config.assistantName);
  const [user, setUser] = useState(config.userName);
  const [color, setColor] = useState(config.accentColor);
  const [voice, setVoice] = useState<VoiceName>(config.voiceName);

  return (
    <OverlayShell
      pal={pal}
      title="CUSTOMISE ASSISTANT"
      subtitle="IDENTITY · VOICE · HUE WHEEL"
      width={460}
      onClose={onClose}
    >
      <div className="flex flex-col gap-3.5">
        <div>
          <div className="text-[10px] font-semibold tracking-[0.16em] mb-1" style={{ color: pal.TEXT_DIM }}>
            ASSISTANT NAME
          </div>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full min-h-[42px] px-3 py-2 text-[13px] outline-none"
            style={{ backgroundColor: pal.DARK, color: pal.WHITE, border: `1px solid ${pal.BORDER_B}` }}
          />
        </div>

        <div>
          <div className="text-[10px] font-semibold tracking-[0.16em] mb-1" style={{ color: pal.TEXT_DIM }}>
            YOUR NAME
          </div>
          <input
            type="text"
            value={user}
            onChange={(e) => setUser(e.target.value)}
            placeholder="Optional (how assistant addresses you)"
            className="w-full min-h-[42px] px-3 py-2 text-[13px] outline-none"
            style={{ backgroundColor: pal.DARK, color: pal.WHITE, border: `1px solid ${pal.BORDER_B}` }}
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="text-[10px] font-semibold tracking-[0.16em]" style={{ color: pal.TEXT_DIM }}>
              VOICE (GEMINI LIVE &amp; MULTILINGUAL TTS)
            </div>
            {onTestVoice && (
              <button
                type="button"
                onClick={() => onTestVoice(voice)}
                className="min-h-[30px] px-2.5 py-1 text-[9.5px] font-bold tracking-[0.12em] cursor-pointer"
                style={{
                  backgroundColor: pal.PRI_GHO,
                  color: pal.PRI,
                  border: `1px solid ${withAlpha(pal.PRI, 0.55)}`,
                }}
              >
                TEST {voice.toUpperCase()}
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {AVAILABLE_VOICES.map((v) => {
              const active = v === voice;
              const meta = VOICE_META[v];
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVoice(v)}
                  className="min-h-[44px] px-2.5 py-1.5 text-left cursor-pointer transition-colors flex flex-col justify-center"
                  style={{
                    backgroundColor: active ? withAlpha(pal.PRI, 0.18) : pal.PANEL2,
                    color: active ? pal.WHITE : pal.TEXT_MED,
                    border: `1px solid ${active ? pal.PRI : pal.BORDER}`,
                  }}
                >
                  <span className="text-[10.5px] font-bold tracking-[0.12em]">{meta.label}</span>
                  <span className="text-[9px] truncate" style={{ color: active ? pal.PRI : pal.TEXT_DIM }}>
                    {meta.tag}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col items-center pt-1">
          <div className="text-[10px] font-semibold tracking-[0.16em] mb-2 self-start" style={{ color: pal.TEXT_DIM }}>
            HUD COLOUR WHEEL ({color.toUpperCase()})
          </div>
          <HueWheel value={color} borderColor={pal.BORDER_B} onPick={setColor} />
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: pal.BORDER }}>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-[10px] font-semibold tracking-[0.14em] cursor-pointer"
            style={{ backgroundColor: pal.PANEL, color: pal.TEXT_MED, border: `1px solid ${pal.BORDER}` }}
          >
            CANCEL
          </button>
          <button
            type="button"
            onClick={() => {
              onSave({
                assistantName: name.trim() || 'J.A.R.V.I.S',
                userName: user.trim(),
                accentColor: color,
                voiceName: voice,
              });
              onClose();
            }}
            className="px-4 py-1.5 text-[10px] font-bold tracking-[0.14em] cursor-pointer"
            style={{ backgroundColor: pal.PRI_GHO, color: pal.PRI, border: `1px solid ${pal.PRI}` }}
          >
            SAVE & APPLY
          </button>
        </div>
      </div>
    </OverlayShell>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// 2B. QUICK VOICE PICKER OVERLAY
// ══════════════════════════════════════════════════════════════════════════════
export const VoiceOverlay: React.FC<{
  pal: Palette;
  currentVoice: VoiceName;
  onSelectVoice: (voice: VoiceName) => void;
  onTestVoice: (voice: VoiceName) => void;
  onClose: () => void;
}> = ({ pal, currentVoice, onSelectVoice, onTestVoice, onClose }) => {
  return (
    <OverlayShell
      pal={pal}
      title="AI VOICE SELECTOR"
      subtitle="INSTANT SWITCH · ALL EXISTING VOICES PRESERVED"
      width={440}
      onClose={onClose}
    >
      <div className="flex flex-col gap-2">
        {AVAILABLE_VOICES.map((v) => {
          const active = v === currentVoice;
          const meta = VOICE_META[v];
          return (
            <div
              key={v}
              className="flex items-center justify-between gap-2 p-2.5 transition-colors"
              style={{
                backgroundColor: active ? withAlpha(pal.PRI, 0.16) : pal.PANEL2,
                border: `1px solid ${active ? pal.PRI : pal.BORDER}`,
              }}
            >
              <button
                type="button"
                onClick={() => {
                  onSelectVoice(v);
                  onClose();
                }}
                className="flex-1 min-h-[40px] text-left flex flex-col justify-center cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <span className="text-[11.5px] font-bold tracking-[0.14em]" style={{ color: active ? pal.WHITE : pal.TEXT }}>
                    {meta.label}
                  </span>
                  {active && (
                    <span className="text-[9px] font-bold tracking-[0.14em]" style={{ color: pal.GREEN }}>
                      ACTIVE
                    </span>
                  )}
                </div>
                <span className="text-[10px]" style={{ color: active ? pal.PRI : pal.TEXT_DIM }}>
                  {meta.tag}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onTestVoice(v)}
                className="min-h-[36px] px-3 text-[9.5px] font-bold tracking-[0.14em] cursor-pointer shrink-0"
                style={{
                  backgroundColor: pal.PRI_GHO,
                  color: pal.PRI,
                  border: `1px solid ${withAlpha(pal.PRI, 0.55)}`,
                }}
              >
                PREVIEW
              </button>
            </div>
          );
        })}
      </div>
    </OverlayShell>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// 3. ENGINE & PROVIDERS OVERLAY (gui/providers_panel.py)
// ══════════════════════════════════════════════════════════════════════════════
export const ProvidersOverlay: React.FC<{
  pal: Palette;
  config: AssistantConfig;
  liveConnected: boolean;
  onUpdateConfig: (patch: Partial<AssistantConfig>) => void;
  onClose: () => void;
}> = ({ pal, config, liveConnected, onUpdateConfig, onClose }) => {
  const [status, setStatus] = useState<{
    geminiConfigured: boolean;
    groqConfigured?: boolean;
    model: string;
    groqModel?: string;
    liveModel: string;
  } | null>(null);

  useEffect(() => {
    fetch('/api/providers')
      .then((r) => r.json())
      .then((d) => setStatus(d))
      .catch(() => {});
  }, []);

  return (
    <OverlayShell
      pal={pal}
      title="ENGINE & PROVIDERS"
      subtitle="GEMINI LIVE · GROQ FAST · STREAMING VOICE"
      width={460}
      onClose={onClose}
    >
      <div className="flex flex-col gap-3.5">
        <div
          className="p-3 flex items-center justify-between"
          style={{
            backgroundColor: withAlpha(status?.geminiConfigured === false ? pal.RED : pal.GREEN, 0.07),
            border: `1px solid ${withAlpha(status?.geminiConfigured === false ? pal.RED : pal.GREEN, 0.35)}`,
          }}
        >
          <div>
            <div
              className="text-[11px] font-bold tracking-[0.16em]"
              style={{ color: status?.geminiConfigured === false ? pal.RED : pal.GREEN }}
            >
              SERVER GEMINI BRIDGE · {status?.geminiConfigured === false ? 'KEY UNSET' : 'ACTIVE'}
            </div>
            <div className="text-[10.5px]" style={{ color: pal.TEXT_MED }}>
              {liveConnected
                ? 'Live bidirectional voice socket connected'
                : status?.geminiConfigured === false
                ? 'Set GEMINI_API_KEY in Settings → Secrets'
                : `${status?.model || 'gemini-3.5-flash-lite'} + ${status?.liveModel || 'gemini-4-live'}`}
            </div>
          </div>
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{ backgroundColor: status?.geminiConfigured === false ? pal.RED : pal.GREEN }}
          />
        </div>

        <div
          className="p-3 flex items-center justify-between"
          style={{
            backgroundColor: withAlpha(status?.groqConfigured ? pal.ACC2 : pal.PRI, 0.07),
            border: `1px solid ${withAlpha(status?.groqConfigured ? pal.ACC2 : pal.BORDER_B, 0.45)}`,
          }}
        >
          <div>
            <div
              className="text-[11px] font-bold tracking-[0.16em]"
              style={{ color: status?.groqConfigured ? pal.ACC2 : pal.TEXT_MED }}
            >
              GROQ FAST LPU · {status?.groqConfigured ? 'ACTIVE' : 'KEY UNSET'}
            </div>
            <div className="text-[10.5px]" style={{ color: pal.TEXT_MED }}>
              {status?.groqConfigured
                ? `${status?.groqModel || 'llama-3.1-8b-instant'} ready for instant voice turnaround`
                : 'Add GROQ_API_KEY in Settings → Secrets (uses Gemini fast fallback until set)'}
            </div>
          </div>
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{ backgroundColor: status?.groqConfigured ? pal.ACC2 : pal.TEXT_DIM }}
          />
        </div>

        <div>
          <div className="text-[10px] font-semibold tracking-[0.16em] mb-1.5" style={{ color: pal.TEXT_DIM }}>
            CONVERSATION ENGINE
          </div>
          <SegmentedGroup
            pal={pal}
            value={config.engineMode}
            onChange={(v) => onUpdateConfig({ engineMode: v as AssistantConfig['engineMode'] })}
            options={[
              { value: 'live', label: 'GEMINI LIVE (VOICE + VISION)' },
              { value: 'groq', label: 'GROQ FAST TALK' },
              { value: 'interactions', label: 'GEMINI FAST HTTP' },
            ]}
          />
        </div>

        <div>
          <div className="text-[10px] font-semibold tracking-[0.16em] mb-1.5" style={{ color: pal.TEXT_DIM }}>
            REASONING THINKING LEVEL
          </div>
          <SegmentedGroup
            pal={pal}
            value={config.thinkingLevel}
            onChange={(v) => onUpdateConfig({ thinkingLevel: v as AssistantConfig['thinkingLevel'] })}
            options={[
              { value: 'MINIMAL', label: 'MINIMAL (FASTEST)' },
              { value: 'LOW', label: 'LOW' },
              { value: 'MEDIUM', label: 'MEDIUM' },
              { value: 'HIGH', label: 'HIGH' },
            ]}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <ToggleChip
            pal={pal}
            label="VOICE OUTPUT"
            checked={config.voiceEnabled}
            onToggle={() => onUpdateConfig({ voiceEnabled: !config.voiceEnabled })}
          />
          <ToggleChip
            pal={pal}
            label="WAKE WORD"
            checked={config.wakeWordEnabled}
            onToggle={() => onUpdateConfig({ wakeWordEnabled: !config.wakeWordEnabled })}
          />
          <ToggleChip
            pal={pal}
            label="PUSH-TO-TALK"
            checked={config.pushToTalkEnabled}
            onToggle={() => onUpdateConfig({ pushToTalkEnabled: !config.pushToTalkEnabled })}
          />
        </div>
      </div>
    </OverlayShell>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// 4. MEMORY OVERLAY (gui/overlays.py MemoryOverlay)
// ══════════════════════════════════════════════════════════════════════════════
export const MemoryOverlay: React.FC<{
  pal: Palette;
  memories: MemoryItem[];
  onAddMemory: (item: Omit<MemoryItem, 'id' | 'updatedAt'>) => void;
  onDeleteMemory: (id: string) => void;
  onClose: () => void;
}> = ({ pal, memories, onAddMemory, onDeleteMemory, onClose }) => {
  const [filterCat, setFilterCat] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [newCat, setNewCat] = useState<MemoryItem['category']>('fact');
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('');

  const visible = memories.filter((m) => {
    if (filterCat !== 'all' && m.category !== filterCat) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return m.key.toLowerCase().includes(q) || m.value.toLowerCase().includes(q);
    }
    return true;
  });

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKey.trim() || !newVal.trim()) return;
    onAddMemory({ category: newCat, key: newKey.trim(), value: newVal.trim() });
    setNewKey('');
    setNewVal('');
  };

  return (
    <OverlayShell
      pal={pal}
      title="MEMORY CORE"
      subtitle={`${memories.length} STORED ENTRIES`}
      width={520}
      onClose={onClose}
    >
      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search stored memories..."
            className="flex-1 px-3 py-1.5 text-[11.5px] outline-none"
            style={{ backgroundColor: pal.DARK, color: pal.WHITE, border: `1px solid ${pal.BORDER_B}` }}
          />
        </div>

        <SegmentedGroup
          pal={pal}
          value={filterCat}
          onChange={setFilterCat}
          options={[
            { value: 'all', label: 'ALL' },
            { value: 'identity', label: 'IDENTITY' },
            { value: 'preference', label: 'PREFERENCE' },
            { value: 'fact', label: 'FACT' },
            { value: 'project', label: 'PROJECT' },
            { value: 'routine', label: 'ROUTINE' },
          ]}
        />

        <div className="max-h-[220px] overflow-y-auto hud-scroll flex flex-col gap-1.5 pr-1">
          {visible.length === 0 ? (
            <div className="text-[11px] py-4 text-center" style={{ color: pal.TEXT_DIM }}>
              No matching memories yet. Ask the assistant to remember something or add one below.
            </div>
          ) : (
            visible.map((m) => (
              <div
                key={m.id}
                className="flex items-start justify-between gap-2 p-2"
                style={{ backgroundColor: pal.PANEL2, border: `1px solid ${pal.BORDER}` }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="px-1.5 py-0.5 text-[8px] font-bold tracking-[0.12em]"
                      style={{ backgroundColor: pal.PRI_GHO, color: pal.PRI }}
                    >
                      {m.category.toUpperCase()}
                    </span>
                    <span className="text-[11px] font-semibold" style={{ color: pal.WHITE }}>
                      {m.key}
                    </span>
                  </div>
                  <div className="text-[11.5px] mt-0.5 break-words" style={{ color: pal.TEXT }}>
                    {m.value}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteMemory(m.id)}
                  className="px-2 py-0.5 text-[9.5px] cursor-pointer shrink-0"
                  style={{ color: pal.RED, border: `1px solid ${withAlpha(pal.RED, 0.35)}` }}
                >
                  DEL
                </button>
              </div>
            ))
          )}
        </div>

        <form onSubmit={add} className="pt-2 border-t flex flex-col gap-2" style={{ borderColor: pal.BORDER }}>
          <div className="text-[10px] font-semibold tracking-[0.14em]" style={{ color: pal.TEXT_DIM }}>
            ADD MEMORY ENTRY
          </div>
          <div className="flex gap-2">
            <select
              value={newCat}
              onChange={(e) => setNewCat(e.target.value as MemoryItem['category'])}
              className="px-2 py-1.5 text-[11px] outline-none"
              style={{ backgroundColor: pal.DARK, color: pal.WHITE, border: `1px solid ${pal.BORDER_B}` }}
            >
              <option value="fact">fact</option>
              <option value="preference">preference</option>
              <option value="identity">identity</option>
              <option value="project">project</option>
              <option value="routine">routine</option>
            </select>
            <input
              type="text"
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              placeholder="Key (e.g. timezone)"
              className="flex-1 px-2.5 py-1.5 text-[11.5px] outline-none"
              style={{ backgroundColor: pal.DARK, color: pal.WHITE, border: `1px solid ${pal.BORDER_B}` }}
            />
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newVal}
              onChange={(e) => setNewVal(e.target.value)}
              placeholder="Value to remember..."
              className="flex-1 px-2.5 py-1.5 text-[11.5px] outline-none"
              style={{ backgroundColor: pal.DARK, color: pal.WHITE, border: `1px solid ${pal.BORDER_B}` }}
            />
            <button
              type="submit"
              className="px-3 py-1.5 text-[10px] font-bold tracking-[0.14em] cursor-pointer"
              style={{ backgroundColor: pal.PRI_GHO, color: pal.PRI, border: `1px solid ${pal.PRI}` }}
            >
              SAVE
            </button>
          </div>
        </form>
      </div>
    </OverlayShell>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// 5. PLUGINS & PLUGIN SETTINGS OVERLAYS
// ══════════════════════════════════════════════════════════════════════════════
export const PluginsOverlay: React.FC<{
  pal: Palette;
  plugins: PluginItem[];
  onTogglePlugin: (id: string) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}> = ({ pal, plugins, onTogglePlugin, onOpenSettings, onClose }) => {
  return (
    <OverlayShell
      pal={pal}
      title="PLUGINS & CAPABILITIES"
      subtitle={`${plugins.filter((p) => p.enabled).length} OF ${plugins.length} ENABLED`}
      width={500}
      onClose={onClose}
    >
      <div className="flex flex-col gap-2">
        {plugins.map((pl) => (
          <div
            key={pl.id}
            className="flex items-center justify-between gap-3 p-2.5"
            style={{ backgroundColor: pal.PANEL2, border: `1px solid ${pl.enabled ? pal.BORDER_B : pal.BORDER}` }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold tracking-[0.12em]" style={{ color: pal.WHITE }}>
                  {pl.name}
                </span>
                <span
                  className="px-1.5 py-0.5 text-[8px] font-bold tracking-[0.1em]"
                  style={{
                    backgroundColor: pl.source === 'academy' ? withAlpha(pal.ACC2, 0.16) : pal.PRI_GHO,
                    color: pl.source === 'academy' ? pal.ACC2 : pal.PRI,
                  }}
                >
                  {pl.source.toUpperCase()}
                </span>
              </div>
              <div className="text-[10.5px] mt-0.5" style={{ color: pal.TEXT_DIM }}>
                {pl.description}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onTogglePlugin(pl.id)}
              className="px-2.5 py-1 text-[9.5px] font-bold tracking-[0.12em] cursor-pointer shrink-0"
              style={{
                backgroundColor: pl.enabled ? withAlpha(pal.GREEN, 0.16) : pal.PANEL,
                color: pl.enabled ? pal.GREEN : pal.TEXT_DIM,
                border: `1px solid ${pl.enabled ? pal.GREEN_D : pal.BORDER}`,
              }}
            >
              {pl.enabled ? 'ENABLED' : 'DISABLED'}
            </button>
          </div>
        ))}
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onOpenSettings}
            className="px-3 py-1.5 text-[10px] font-semibold tracking-[0.14em] cursor-pointer"
            style={{ backgroundColor: pal.PRI_GHO, color: pal.PRI, border: `1px solid ${pal.PRI}` }}
          >
            OPEN PLUGIN SETTINGS
          </button>
        </div>
      </div>
    </OverlayShell>
  );
};

export const PluginSettingsOverlay: React.FC<{
  pal: Palette;
  plugins: PluginItem[];
  onUpdatePluginSetting: (id: string, key: string, value: string | boolean | number) => void;
  onClose: () => void;
}> = ({ pal, plugins, onUpdatePluginSetting, onClose }) => {
  const configurable = plugins.filter((p) => Object.keys(p.settings).length > 0);
  return (
    <OverlayShell
      pal={pal}
      title="PLUGIN SETTINGS"
      subtitle="DEFAULT UNITS, FORMATS & BEHAVIOUR"
      width={460}
      onClose={onClose}
    >
      <div className="flex flex-col gap-3">
        {configurable.map((pl) => (
          <div key={pl.id} className="p-3" style={{ backgroundColor: pal.PANEL2, border: `1px solid ${pal.BORDER}` }}>
            <div className="text-[11px] font-bold tracking-[0.16em] mb-2" style={{ color: pal.PRI }}>
              {pl.name}
            </div>
            <div className="flex flex-col gap-2">
              {Object.entries(pl.settings).map(([k, val]) => (
                <div key={k} className="flex items-center justify-between gap-3">
                  <span className="text-[10.5px] uppercase tracking-[0.1em]" style={{ color: pal.TEXT_MED }}>
                    {k.replace(/_/g, ' ')}
                  </span>
                  {typeof val === 'boolean' ? (
                    <button
                      type="button"
                      onClick={() => onUpdatePluginSetting(pl.id, k, !val)}
                      className="px-2.5 py-0.5 text-[9.5px] font-bold cursor-pointer"
                      style={{
                        color: val ? pal.GREEN : pal.TEXT_DIM,
                        border: `1px solid ${val ? pal.GREEN_D : pal.BORDER}`,
                        backgroundColor: pal.PANEL,
                      }}
                    >
                      {val ? 'ON' : 'OFF'}
                    </button>
                  ) : (
                    <input
                      type="text"
                      value={String(val)}
                      onChange={(e) => onUpdatePluginSetting(pl.id, k, e.target.value)}
                      className="w-40 px-2 py-1 text-[11px] outline-none"
                      style={{ backgroundColor: pal.DARK, color: pal.WHITE, border: `1px solid ${pal.BORDER_B}` }}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </OverlayShell>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// 6. AUDIO DEVICES OVERLAY
// ══════════════════════════════════════════════════════════════════════════════
export const AudioDeviceOverlay: React.FC<{
  pal: Palette;
  micId: string;
  speakerId: string;
  onSelectMic: (id: string) => void;
  onSelectSpeaker: (id: string) => void;
  onClose: () => void;
}> = ({ pal, micId, speakerId, onSelectMic, onSelectSpeaker, onClose }) => {
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [speakers, setSpeakers] = useState<MediaDeviceInfo[]>([]);
  const [err, setErr] = useState('');

  useEffect(() => {
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((list) => {
        setMics(list.filter((d) => d.kind === 'audioinput'));
        setSpeakers(list.filter((d) => d.kind === 'audiooutput'));
      })
      .catch((e) => setErr(e?.message || 'Unable to query audio hardware'));
  }, []);

  return (
    <OverlayShell
      pal={pal}
      title="AUDIO DEVICES"
      subtitle="BROWSER MICROPHONE & OUTPUT ROUTING"
      width={440}
      onClose={onClose}
    >
      <div className="flex flex-col gap-4">
        {err && (
          <div className="text-[11px] p-2" style={{ color: pal.RED, border: `1px solid ${pal.RED}` }}>
            {err}
          </div>
        )}
        <div>
          <div className="text-[10px] font-semibold tracking-[0.16em] mb-1.5" style={{ color: pal.TEXT_DIM }}>
            INPUT MICROPHONE
          </div>
          <select
            value={micId}
            onChange={(e) => onSelectMic(e.target.value)}
            className="w-full px-3 py-2 text-[11.5px] outline-none"
            style={{ backgroundColor: pal.DARK, color: pal.WHITE, border: `1px solid ${pal.BORDER_B}` }}
          >
            <option value="">System Default Microphone</option>
            {mics.map((m, i) => (
              <option key={m.deviceId || i} value={m.deviceId}>
                {m.label || `Microphone ${i + 1}`}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="text-[10px] font-semibold tracking-[0.16em] mb-1.5" style={{ color: pal.TEXT_DIM }}>
            OUTPUT SPEAKER
          </div>
          <select
            value={speakerId}
            onChange={(e) => onSelectSpeaker(e.target.value)}
            className="w-full px-3 py-2 text-[11.5px] outline-none"
            style={{ backgroundColor: pal.DARK, color: pal.WHITE, border: `1px solid ${pal.BORDER_B}` }}
          >
            <option value="">System Default Output</option>
            {speakers.map((s, i) => (
              <option key={s.deviceId || i} value={s.deviceId}>
                {s.label || `Speaker ${i + 1}`}
              </option>
            ))}
          </select>
        </div>
      </div>
    </OverlayShell>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// 7. REMOTE CONTROL PAIRING OVERLAY (gui/overlays.py RemoteKeyOverlay)
// ══════════════════════════════════════════════════════════════════════════════
export const RemoteOverlay: React.FC<{
  pal: Palette;
  onClose: () => void;
}> = ({ pal, onClose }) => {
  const [info, setInfo] = useState<RemotePairingInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    fetch('/api/remote/pairing')
      .then((r) => r.json())
      .then((d) => setInfo(d))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const revoke = async () => {
    await fetch('/api/remote/revoke', { method: 'POST' });
    load();
  };

  return (
    <OverlayShell
      pal={pal}
      title="REMOTE CONTROL"
      subtitle="PAIR PHONE DASHBOARD VIA QR OR KEY"
      width={420}
      onClose={onClose}
    >
      {loading || !info ? (
        <div className="py-8 text-center text-[11px] tracking-[0.18em]" style={{ color: pal.PRI }}>
          GENERATING PAIRING CREDENTIALS...
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="p-2" style={{ border: `1px solid ${pal.BORDER_B}`, backgroundColor: '#00060a' }}>
            <img src={info.qrDataUrl} alt="Pairing QR" className="w-[180px] h-[180px]" />
          </div>

          <div
            className="w-full py-2 px-3 font-hud-mono text-[18px] font-bold tracking-[0.26em]"
            style={{ backgroundColor: pal.DARK, color: pal.PRI, border: `1px solid ${pal.BORDER_B}` }}
          >
            {info.key}
          </div>

          <a
            href={info.url}
            target="_blank"
            rel="noreferrer"
            className="text-[10.5px] underline break-all"
            style={{ color: pal.TEXT_MED }}
          >
            {info.url}
          </a>

          <div className="w-full text-left pt-2 border-t" style={{ borderColor: pal.BORDER }}>
            <div className="text-[10px] font-semibold tracking-[0.16em] mb-1" style={{ color: pal.TEXT_DIM }}>
              CONNECTED DEVICES ({info.devices.length})
            </div>
            {info.devices.length === 0 ? (
              <div className="text-[10.5px]" style={{ color: pal.TEXT_DIM }}>
                No remote devices paired yet.
              </div>
            ) : (
              info.devices.map((d) => (
                <div key={d.id} className="text-[11px] flex justify-between py-0.5" style={{ color: pal.TEXT }}>
                  <span>{d.label}</span>
                  <span className="font-hud-mono text-[9.5px]" style={{ color: pal.GREEN }}>
                    ACTIVE
                  </span>
                </div>
              ))
            )}
          </div>

          <button
            type="button"
            onClick={revoke}
            className="w-full py-2 text-[10px] font-bold tracking-[0.16em] cursor-pointer mt-1"
            style={{
              backgroundColor: blendHex(pal.RED, 0.1, pal.BG),
              color: pal.RED,
              border: `1px solid ${withAlpha(pal.RED, 0.5)}`,
            }}
          >
            REVOKE ALL DEVICES &amp; ROTATE KEY
          </button>
        </div>
      )}
    </OverlayShell>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// 8. UNLOCK PIN OVERLAY
// ══════════════════════════════════════════════════════════════════════════════
export const PinOverlay: React.FC<{
  pal: Palette;
  currentPin: string;
  onSavePin: (pin: string) => void;
  onLockNow: () => void;
  onClose: () => void;
}> = ({ pal, currentPin, onSavePin, onLockNow, onClose }) => {
  const [pin, setPin] = useState(currentPin);
  return (
    <OverlayShell
      pal={pal}
      title="HUD UNLOCK PIN"
      subtitle="PROTECT HUD SESSION WITH LOCK SCREEN"
      width={380}
      onClose={onClose}
    >
      <div className="flex flex-col gap-3">
        <div className="text-[11.5px]" style={{ color: pal.TEXT_MED }}>
          Enter a numeric PIN or passphrase to protect your HUD behind the Mark LVIII Lock Screen. Leave blank to disable.
        </div>
        <input
          type="password"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="Enter PIN (e.g. 5858)"
          className="w-full px-3 py-2 text-[13px] outline-none font-hud-mono tracking-[0.2em]"
          style={{ backgroundColor: pal.DARK, color: pal.WHITE, border: `1px solid ${pal.BORDER_B}` }}
        />
        <div className="flex items-center justify-between gap-2 pt-2">
          {pin.trim() ? (
            <button
              type="button"
              onClick={() => {
                onSavePin(pin.trim());
                onClose();
                onLockNow();
              }}
              className="px-3 py-1.5 text-[10px] font-bold tracking-[0.14em] cursor-pointer"
              style={{
                backgroundColor: blendHex(pal.RED, 0.12, pal.BG),
                color: pal.RED,
                border: `1px solid ${withAlpha(pal.RED, 0.55)}`,
              }}
            >
              SAVE &amp; LOCK NOW
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                onSavePin('');
                onClose();
              }}
              className="px-3 py-1.5 text-[10px] font-semibold tracking-[0.14em] cursor-pointer"
              style={{ backgroundColor: pal.PANEL, color: pal.TEXT_DIM, border: `1px solid ${pal.BORDER}` }}
            >
              CLEAR PIN
            </button>
            <button
              type="button"
              onClick={() => {
                onSavePin(pin.trim());
                onClose();
              }}
              className="px-3.5 py-1.5 text-[10px] font-bold tracking-[0.14em] cursor-pointer"
              style={{ backgroundColor: pal.PRI_GHO, color: pal.PRI, border: `1px solid ${pal.PRI}` }}
            >
              SAVE
            </button>
          </div>
        </div>
      </div>
    </OverlayShell>
  );
};
