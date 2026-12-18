import React, { useEffect, useRef, useState } from 'react';
import { blendHex, withAlpha, type Palette } from '../lib/theme';
import type { AssistantConfig, LogEntry, LookSettings, VoiceName } from '../lib/types';
import { HoloPanel } from './HoloPanel';
import { HudIcon } from './HudIcons';

export interface RightModulesProps {
  pal: Palette;
  look: LookSettings;
  logs: LogEntry[];
  muted: boolean;
  voiceEnabled: boolean;
  voiceName: VoiceName;
  engineMode: AssistantConfig['engineMode'];
  groqConfigured?: boolean;
  cameraOn: boolean;
  liveConnected: boolean;
  busy: boolean;
  uploadedFileName: string | null;
  onSendText: (text: string) => void;
  onFilePicked: (file: File, mode: 'analyze' | 'review') => void;
  onToggleMute: () => void;
  onToggleVoice: () => void;
  onOpenVoicePicker: () => void;
  onSetEngineMode: (mode: AssistantConfig['engineMode']) => void;
  onInterrupt: () => void;
  onToggleCamera: () => void;
  className?: string;
  compactCoreOnly?: boolean;
  onSwitchToComms?: () => void;
  panelRefs: {
    comm: React.RefObject<HTMLDivElement | null>;
    cmd: React.RefObject<HTMLDivElement | null>;
  };
}

export const RightModules: React.FC<RightModulesProps> = ({
  pal,
  look,
  logs,
  muted,
  voiceEnabled,
  voiceName,
  engineMode,
  groqConfigured = false,
  cameraOn,
  liveConnected,
  busy,
  uploadedFileName,
  onSendText,
  onFilePicked,
  onToggleMute,
  onToggleVoice,
  onOpenVoicePicker,
  onSetEngineMode,
  onInterrupt,
  onToggleCamera,
  className,
  compactCoreOnly = false,
  onSwitchToComms,
  panelRefs,
}) => {
  const [input, setInput] = useState('');
  const [focused, setFocused] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const logEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [logs]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    setInput('');
    onSendText(trimmed);
  };

  const tagColors = (tag: LogEntry['tag']) => {
    switch (tag) {
      case 'you':
        return { label: pal.WHITE, text: pal.WHITE };
      case 'ai':
        return { label: pal.PRI, text: pal.TEXT };
      case 'err':
        return { label: pal.RED, text: pal.RED };
      case 'file':
        return { label: pal.ACC2, text: pal.TEXT };
      case 'quiz':
        return { label: pal.GREEN, text: pal.TEXT };
      default:
        return { label: pal.TEXT_DIM, text: pal.TEXT_DIM };
    }
  };

  const latestReply = [...logs].reverse().find((l) => l.tag === 'ai' || l.tag === 'err');

  return (
    <aside className={className || 'w-[300px] xl:w-[340px] shrink-0 flex flex-col gap-2.5 min-h-0 z-10'}>
      {compactCoreOnly && latestReply && (
        <button
          type="button"
          onClick={onSwitchToComms}
          className="w-full text-left px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer"
          style={{
            backgroundColor: withAlpha(pal.PANEL, 0.85),
            border: `1px solid ${withAlpha(latestReply.tag === 'err' ? pal.RED : pal.PRI, 0.32)}`,
          }}
        >
          <span
            className="text-[11px] truncate"
            style={{ color: latestReply.tag === 'err' ? pal.RED : pal.TEXT }}
          >
            <strong style={{ color: pal.PRI }}>{latestReply.label}:</strong> {latestReply.text}
          </span>
          <span className="text-[9px] font-semibold tracking-[0.12em] shrink-0" style={{ color: pal.TEXT_DIM }}>
            LOG →
          </span>
        </button>
      )}

      {/* 06 COMMUNICATIONS */}
      {!compactCoreOnly && (
        <HoloPanel
          panelRef={panelRefs.comm}
          title="COMMUNICATIONS"
          code={liveConnected ? 'LIVE' : 'LOG'}
          side="right"
          index={6}
          pal={pal}
          look={look}
          className="flex-1 min-h-0"
        >
          <div className="flex-1 overflow-y-auto hud-scroll pr-1 flex flex-col gap-2.5 select-text">
            {logs.map((entry) => {
              const cols = tagColors(entry.tag);
              return (
                <div key={entry.id} className="leading-snug">
                  <div className="flex items-center justify-between text-[9px] tracking-[0.16em] font-semibold">
                    <span style={{ color: cols.label }}>{entry.label}</span>
                    <span className="font-hud-mono opacity-60" style={{ color: pal.TEXT_DIM }}>
                      {entry.timestamp}
                    </span>
                  </div>
                  <div
                    className="text-[12.5px] whitespace-pre-wrap break-words mt-0.5"
                    style={{ color: cols.text }}
                  >
                    {entry.text}
                  </div>
                </div>
              );
            })}
            {busy && (
              <div className="text-[10.5px] tracking-[0.16em] animate-pulse" style={{ color: pal.ACC2 }}>
                PROCESSING...
              </div>
            )}
            <div ref={logEndRef} />
          </div>
        </HoloPanel>
      )}

      {/* 07 COMMAND INPUT */}
      <HoloPanel
        panelRef={panelRefs.cmd}
        title="COMMAND"
        code="INPUT"
        side="right"
        index={7}
        pal={pal}
        look={look}
      >
        <div className="flex flex-col gap-2">
          {/* FileDropZone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) onFilePicked(f, reviewMode ? 'review' : 'analyze');
            }}
            onClick={() => fileInputRef.current?.click()}
            className="relative flex items-center justify-between px-3 py-2 cursor-pointer transition-colors"
            style={{
              backgroundColor: blendHex(pal.PRI, dragging ? 0.16 : 0.05, pal.BG),
              border: `1px dashed ${withAlpha(pal.PRI, dragging ? 0.95 : 0.4)}`,
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onFilePicked(f, reviewMode ? 'review' : 'analyze');
                e.target.value = '';
              }}
            />
            <div className="flex items-center gap-2 min-w-0">
              <HudIcon kind="plus" size={14} color={pal.PRI} />
              <span className="text-[10.5px] font-semibold tracking-[0.12em] truncate" style={{ color: pal.TEXT_MED }}>
                DROP FILE OR CLICK TO UPLOAD
              </span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setReviewMode((v) => !v);
              }}
              className="px-1.5 py-0.5 text-[8.5px] font-bold tracking-[0.1em] shrink-0 cursor-pointer"
              style={{
                color: reviewMode ? pal.ACC2 : pal.TEXT_DIM,
                border: `1px solid ${reviewMode ? pal.ACC2 : pal.BORDER}`,
                backgroundColor: pal.BG,
              }}
              title="Toggle between general analysis and structured document review"
            >
              {reviewMode ? 'REVIEW' : 'ANALYZE'}
            </button>
          </div>

          <div className="text-[10px] truncate" style={{ color: pal.TEXT_DIM }}>
            {uploadedFileName ? `Loaded: ${uploadedFileName}` : 'No file loaded'}
          </div>

          {/* CommandFrame Input Row */}
          <form
            onSubmit={handleSubmit}
            className="relative flex items-center h-[40px] px-2.5 gap-2"
            style={{
              backgroundColor: blendHex(pal.PRI, focused ? 0.1 : 0.06, pal.BG),
              border: `1px solid ${blendHex(pal.PRI, focused ? 0.95 : 0.5, pal.BG)}`,
              clipPath:
                'polygon(8px 0%, 100% 0%, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0% 100%, 0% 8px)',
            }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder="Send a command to J.A.R.V.I.S..."
              className="flex-1 bg-transparent text-[12.5px] outline-none placeholder:opacity-50"
              style={{ color: pal.WHITE }}
            />
            <button
              type="submit"
              title="Send command"
              className="w-7 h-7 flex items-center justify-center cursor-pointer transition-opacity hover:opacity-80"
              style={{ color: pal.PRI }}
            >
              <HudIcon kind="send" size={15} color={pal.PRI} />
            </button>
          </form>

          {/* Engine Toggle: GEMINI vs GROQ Fast */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[9.5px] font-semibold tracking-[0.14em] shrink-0" style={{ color: pal.TEXT_DIM }}>
              ENGINE
            </span>
            <div
              className="flex-1 grid grid-cols-2 p-0.5 gap-0.5"
              style={{
                backgroundColor: pal.BG,
                border: `1px solid ${pal.BORDER}`,
              }}
            >
              <button
                type="button"
                onClick={() => onSetEngineMode('live')}
                title="Switch to Gemini Live & Flash engine"
                className="min-h-[30px] px-2 text-[9.5px] font-bold tracking-[0.14em] cursor-pointer transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: engineMode !== 'groq' ? withAlpha(pal.PRI, 0.2) : 'transparent',
                  color: engineMode !== 'groq' ? pal.WHITE : pal.TEXT_DIM,
                  border: engineMode !== 'groq' ? `1px solid ${withAlpha(pal.PRI, 0.65)}` : '1px solid transparent',
                }}
              >
                GEMINI
              </button>
              <button
                type="button"
                onClick={() => onSetEngineMode('groq')}
                title={
                  groqConfigured
                    ? 'Switch to Groq ultra-fast engine'
                    : 'Switch to Groq fast mode (uses Gemini fallback if GROQ_API_KEY is unset)'
                }
                className="min-h-[30px] px-2 text-[9.5px] font-bold tracking-[0.14em] cursor-pointer transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: engineMode === 'groq' ? withAlpha(pal.ACC2, 0.2) : 'transparent',
                  color: engineMode === 'groq' ? pal.ACC2 : pal.TEXT_DIM,
                  border: engineMode === 'groq' ? `1px solid ${withAlpha(pal.ACC2, 0.7)}` : '1px solid transparent',
                }}
              >
                GROQ FAST
              </button>
            </div>
          </div>

          {/* Action Buttons: MIC + INTERRUPT + SOUND + CHANGE VOICE + VISION */}
          <div className="flex items-center gap-1.5 lg:gap-1.5">
            <button
              type="button"
              onClick={onToggleMute}
              title="Mute or unmute the microphone [F4]"
              className="flex-1 min-h-[42px] lg:h-[38px] lg:min-h-0 flex items-center justify-center lg:justify-start gap-2 px-2.5 lg:px-3 text-[11px] font-semibold tracking-[0.12em] lg:tracking-[0.14em] cursor-pointer transition-colors"
              style={{
                color: muted ? pal.MUTED_C : pal.GREEN,
                backgroundColor: blendHex(muted ? pal.MUTED_C : pal.GREEN, 0.08, pal.BG),
                border: `1px solid ${blendHex(muted ? pal.MUTED_C : pal.GREEN, 0.45, pal.BG)}`,
                clipPath:
                  'polygon(6px 0%, 100% 0%, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0% 100%, 0% 6px)',
              }}
            >
              <HudIcon kind={muted ? 'mic_off' : 'mic'} size={15} color={muted ? pal.MUTED_C : pal.GREEN} />
              <span className="truncate">{muted ? 'MIC MUTED' : 'MIC ACTIVE'}</span>
            </button>

            <button
              type="button"
              onClick={onInterrupt}
              title="Stop the assistant mid-sentence [ESC]"
              className="flex-1 min-h-[42px] lg:h-[38px] lg:min-h-0 flex items-center justify-center lg:justify-start gap-2 px-2.5 lg:px-3 text-[11px] font-semibold tracking-[0.12em] lg:tracking-[0.14em] cursor-pointer transition-colors"
              style={{
                color: pal.MUTED_C,
                backgroundColor: blendHex(pal.MUTED_C, 0.06, pal.BG),
                border: `1px solid ${blendHex(pal.MUTED_C, 0.42, pal.BG)}`,
                clipPath:
                  'polygon(6px 0%, 100% 0%, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0% 100%, 0% 6px)',
              }}
            >
              <HudIcon kind="stop" size={14} color={pal.MUTED_C} />
              <span className="truncate">STOP</span>
            </button>

            <button
              type="button"
              onClick={onToggleVoice}
              title={voiceEnabled ? 'Spoken voice output ON (click to mute speech)' : 'Spoken voice output OFF (click to enable speech)'}
              aria-label={voiceEnabled ? 'Mute spoken voice output' : 'Enable spoken voice output'}
              className="w-[42px] h-[42px] lg:w-[38px] lg:h-[38px] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              style={{
                color: voiceEnabled ? pal.PRI : pal.TEXT_DIM,
                backgroundColor: blendHex(voiceEnabled ? pal.PRI : pal.TEXT_DIM, voiceEnabled ? 0.12 : 0.05, pal.BG),
                border: `1px solid ${blendHex(voiceEnabled ? pal.PRI : pal.TEXT_DIM, voiceEnabled ? 0.55 : 0.3, pal.BG)}`,
                clipPath:
                  'polygon(6px 0%, 100% 0%, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0% 100%, 0% 6px)',
              }}
            >
              <HudIcon kind={voiceEnabled ? 'sound' : 'sound_off'} size={15} color={voiceEnabled ? pal.PRI : pal.TEXT_DIM} />
            </button>

            <button
              type="button"
              onClick={onOpenVoicePicker}
              title={`Change AI Voice (Current: ${voiceName})`}
              aria-label={`Change AI Voice (${voiceName})`}
              className="w-[42px] h-[42px] lg:w-[38px] lg:h-[38px] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              style={{
                color: pal.ACC2,
                backgroundColor: blendHex(pal.ACC2, 0.1, pal.BG),
                border: `1px solid ${blendHex(pal.ACC2, 0.5, pal.BG)}`,
                clipPath:
                  'polygon(6px 0%, 100% 0%, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0% 100%, 0% 6px)',
              }}
            >
              <HudIcon kind="voice" size={15} color={pal.ACC2} />
            </button>

            <button
              type="button"
              onClick={onToggleCamera}
              title="Toggle live webcam vision feed"
              className="w-[42px] h-[42px] lg:w-[38px] lg:h-[38px] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              style={{
                color: cameraOn ? pal.GREEN : pal.PRI,
                backgroundColor: blendHex(cameraOn ? pal.GREEN : pal.PRI, cameraOn ? 0.16 : 0.06, pal.BG),
                border: `1px solid ${blendHex(cameraOn ? pal.GREEN : pal.PRI, 0.48, pal.BG)}`,
                clipPath:
                  'polygon(6px 0%, 100% 0%, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0% 100%, 0% 6px)',
              }}
            >
              <HudIcon kind="camera" size={15} color={cameraOn ? pal.GREEN : pal.PRI} />
            </button>
          </div>
        </div>
      </HoloPanel>
    </aside>
  );
};
