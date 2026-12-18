import React, { useState } from 'react';
import { VOICE_META, blendHex, withAlpha, type Palette } from '../lib/theme';
import type {
  ActiveOverlay,
  AssistantConfig,
  ConfirmPromptData,
  ContentPanelData,
  HudStyle,
  QuizData,
  ReviewFinding,
} from '../lib/types';
import { PWAInstallButton } from '../lib/usePWA';
import { FrameDecorBox } from './HoloPanel';

/**
 * Mark LVIII Content / Code / Structured Document Review collapsible drawer below Center HUD
 */
export const CenterContentPanel: React.FC<{
  pal: Palette;
  content: ContentPanelData;
  onClose: () => void;
}> = ({ pal, content, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const badgeCol =
    content.mode === 'review' ? pal.ACC2 : content.mode === 'code' ? pal.GREEN : pal.PRI;
  const badgeText =
    content.mode === 'review' ? 'REVIEW' : content.mode === 'code' ? 'CODE' : 'TEXT';

  const copyPayload = () => {
    const raw =
      content.mode === 'review'
        ? [
            content.summary || '',
            ...(content.findings || []).map(
              (f) => `[${f.severity.toUpperCase()}] ${f.heading}: ${f.detail || ''}`
            ),
          ]
            .filter(Boolean)
            .join('\n')
        : content.text || '';
    navigator.clipboard?.writeText(raw).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  const sevMeta = (sev: ReviewFinding['severity']) => {
    if (sev === 'serious') return { mark: '▲', label: 'SERIOUS', col: pal.RED };
    if (sev === 'caution') return { mark: '●', label: 'CAUTION', col: pal.ACC2 };
    return { mark: '·', label: 'NOTE', col: pal.PRI };
  };

  return (
    <div
      className="mx-0 lg:mx-3 mb-1.5 lg:mb-2 shrink-0 flex flex-col overflow-hidden transition-all"
      style={{
        maxHeight: collapsed ? 36 : '34dvh',
        backgroundColor: withAlpha(pal.PANEL, 0.94),
        border: `1px solid ${withAlpha(pal.PRI, 0.35)}`,
        boxShadow: `0 0 24px ${withAlpha(pal.PRI, 0.12)}`,
      }}
    >
      <div
        className="flex items-center justify-between h-[34px] px-3 shrink-0"
        style={{
          backgroundColor: withAlpha(pal.PRI, 0.06),
          borderBottom: collapsed ? 'none' : `1px solid ${pal.BORDER}`,
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="px-1.5 py-0.5 text-[8.5px] font-bold tracking-[0.14em]"
            style={{ backgroundColor: withAlpha(badgeCol, 0.18), color: badgeCol, border: `1px solid ${withAlpha(badgeCol, 0.5)}` }}
          >
            {badgeText}
          </span>
          <span className="text-[11px] font-semibold tracking-[0.16em] truncate" style={{ color: pal.WHITE }}>
            {content.title}
          </span>
          {content.language && (
            <span className="font-hud-mono text-[9.5px]" style={{ color: pal.TEXT_DIM }}>
              [{content.language}]
            </span>
          )}
          <span className="font-hud-mono text-[9.5px]" style={{ color: pal.TEXT_DIM }}>
            {content.timestamp}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={copyPayload}
            className="px-2 py-0.5 text-[9px] font-semibold tracking-[0.1em] cursor-pointer"
            style={{
              backgroundColor: pal.PANEL2,
              color: copied ? pal.GREEN : pal.TEXT,
              border: `1px solid ${pal.BORDER}`,
            }}
          >
            {copied ? 'COPIED' : 'COPY'}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="px-2 py-0.5 text-[9px] font-semibold tracking-[0.1em] cursor-pointer"
            style={{ backgroundColor: pal.PANEL2, color: pal.TEXT_MED, border: `1px solid ${pal.BORDER}` }}
          >
            {collapsed ? 'EXPAND' : 'HIDE'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-0.5 text-[9px] font-semibold cursor-pointer"
            style={{
              backgroundColor: pal.PANEL2,
              color: pal.RED,
              border: `1px solid ${withAlpha(pal.RED, 0.4)}`,
            }}
          >
            ✕
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="flex-1 min-h-0 overflow-y-auto hud-scroll px-3 py-2.5 select-text">
          {content.mode === 'review' ? (
            <div className="flex flex-col gap-2.5 text-[12px]">
              {content.summary && (
                <div
                  className="p-2 leading-relaxed"
                  style={{
                    backgroundColor: withAlpha(pal.PRI, 0.05),
                    borderLeft: `2px solid ${pal.PRI}`,
                    color: pal.WHITE,
                  }}
                >
                  {content.summary}
                </div>
              )}

              {(content.findings || []).map((f, idx) => {
                const sm = sevMeta(f.severity);
                return (
                  <div
                    key={idx}
                    className="p-2 flex flex-col gap-1"
                    style={{
                      backgroundColor: withAlpha(sm.col, 0.05),
                      border: `1px solid ${withAlpha(sm.col, 0.25)}`,
                    }}
                  >
                    <div className="flex items-center gap-2 font-semibold text-[11px] tracking-[0.08em]" style={{ color: sm.col }}>
                      <span>{sm.mark}</span>
                      <span>{sm.label}</span>
                      <span style={{ color: pal.WHITE }}>{f.heading}</span>
                    </div>
                    {f.detail && (
                      <div className="text-[11.5px] leading-snug" style={{ color: pal.TEXT }}>
                        {f.detail}
                      </div>
                    )}
                    {f.quote && (
                      <div
                        className="font-hud-mono text-[10.5px] px-2 py-1 mt-0.5"
                        style={{ backgroundColor: pal.BG, color: pal.TEXT_MED, borderLeft: `2px solid ${pal.BORDER_B}` }}
                      >
                        &ldquo;{f.quote}&rdquo;
                      </div>
                    )}
                    {f.suggestion && (
                      <div className="text-[11px] mt-0.5" style={{ color: pal.GREEN }}>
                        Suggestion: {f.suggestion}
                      </div>
                    )}
                  </div>
                );
              })}

              {content.unclear && content.unclear.length > 0 && (
                <div className="pt-1">
                  <div className="text-[10px] font-semibold tracking-[0.14em] mb-1" style={{ color: pal.AMB }}>
                    UNCLEAR / NEEDS CLARIFICATION
                  </div>
                  <ul className="list-disc pl-4 text-[11.5px] space-y-0.5" style={{ color: pal.TEXT_MED }}>
                    {content.unclear.map((u, i) => (
                      <li key={i}>{u}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : content.mode === 'code' ? (
            <pre
              className="font-hud-mono text-[11.5px] leading-relaxed whitespace-pre-wrap break-words"
              style={{ color: pal.WHITE }}
            >
              {content.text}
            </pre>
          ) : (
            <div className="text-[12.5px] leading-relaxed whitespace-pre-wrap break-words" style={{ color: pal.TEXT }}>
              {content.text}
            </div>
          )}

          {content.sources && content.sources.length > 0 && (
            <div className="mt-3 pt-2 border-t flex flex-wrap gap-2" style={{ borderColor: pal.BORDER }}>
              <span className="text-[9.5px] font-semibold tracking-[0.14em]" style={{ color: pal.TEXT_DIM }}>
                SOURCES:
              </span>
              {content.sources.map((src, i) => (
                <a
                  key={i}
                  href={src.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] underline hover:brightness-125 truncate max-w-[240px]"
                  style={{ color: pal.PRI }}
                >
                  {src.title || src.url}
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * Mark LVIII Interactive Quiz Panel below Center HUD
 */
export const CenterQuizPanel: React.FC<{
  pal: Palette;
  quiz: QuizData;
  onSubmitResults: (summaryText: string) => void;
  onClose: () => void;
}> = ({ pal, quiz, onSubmitResults, onClose }) => {
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [freeText, setFreeText] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const questions = quiz.questions || [];
  const total = questions.length;
  const current = questions[idx];

  const handleSelectOption = (opt: string) => {
    setAnswers((prev) => ({ ...prev, [idx]: opt }));
    if (idx + 1 < total) {
      setTimeout(() => {
        setIdx((i) => i + 1);
        setFreeText('');
      }, 200);
    } else {
      finishQuiz({ ...answers, [idx]: opt });
    }
  };

  const handleNext = () => {
    const val = (current?.options?.length ? answers[idx] : freeText.trim() || answers[idx]) || '';
    const nextAns = val ? { ...answers, [idx]: val } : answers;
    if (val) setAnswers(nextAns);
    if (idx + 1 < total) {
      setIdx((i) => i + 1);
      setFreeText('');
    } else {
      finishQuiz(nextAns);
    }
  };

  const finishQuiz = (finalAns: Record<number, string>) => {
    setSubmitted(true);
    const lines = questions.map((q, i) => `Q${i + 1}: ${q.question}\nMy Answer: ${finalAns[i] || '(skipped)'}`);
    onSubmitResults(`Quiz completed on "${quiz.topic}". Please grade my answers:\n${lines.join('\n\n')}`);
  };

  if (!current) return null;

  return (
    <div
      className="mx-0 lg:mx-3 mb-1.5 lg:mb-2 shrink-0 flex flex-col overflow-hidden"
      style={{
        backgroundColor: withAlpha(pal.PANEL, 0.95),
        border: `1px solid ${withAlpha(pal.GREEN, 0.45)}`,
        boxShadow: `0 0 24px ${withAlpha(pal.GREEN, 0.14)}`,
      }}
    >
      <div
        className="flex items-center justify-between h-[34px] px-3"
        style={{ backgroundColor: withAlpha(pal.GREEN, 0.08), borderBottom: `1px solid ${pal.BORDER}` }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="px-1.5 py-0.5 text-[8.5px] font-bold tracking-[0.14em]"
            style={{ backgroundColor: withAlpha(pal.GREEN, 0.2), color: pal.GREEN, border: `1px solid ${pal.GREEN_D}` }}
          >
            QUIZ
          </span>
          <span className="text-[11px] font-semibold tracking-[0.14em] truncate" style={{ color: pal.WHITE }}>
            {quiz.topic.toUpperCase()}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-hud-mono text-[10.5px]" style={{ color: pal.PRI }}>
            {idx + 1} / {total}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-0.5 text-[9px] font-semibold cursor-pointer"
            style={{ backgroundColor: pal.PANEL2, color: pal.RED, border: `1px solid ${withAlpha(pal.RED, 0.4)}` }}
          >
            ✕
          </button>
        </div>
      </div>

      <div className="p-3 flex flex-col gap-2.5">
        {submitted ? (
          <div className="text-[12px] leading-relaxed" style={{ color: pal.GREEN }}>
            Quiz responses submitted to {quiz.topic}. Review feedback in Communications.
          </div>
        ) : (
          <>
            <div className="text-[12.5px] font-medium leading-snug" style={{ color: pal.WHITE }}>
              {current.question}
            </div>
            {current.options && current.options.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {current.options.map((opt, oi) => {
                  const chosen = answers[idx] === opt;
                  return (
                    <button
                      key={oi}
                      type="button"
                      onClick={() => handleSelectOption(opt)}
                      className="text-left px-2.5 py-1.5 text-[11.5px] cursor-pointer transition-colors"
                      style={{
                        backgroundColor: chosen ? withAlpha(pal.PRI, 0.18) : pal.PANEL2,
                        color: chosen ? pal.WHITE : pal.TEXT,
                        border: `1px solid ${chosen ? pal.PRI : pal.BORDER}`,
                      }}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={freeText}
                  onChange={(e) => setFreeText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleNext()}
                  placeholder="Type your answer..."
                  className="flex-1 px-2.5 py-1.5 text-[12px] outline-none"
                  style={{
                    backgroundColor: pal.DARK,
                    color: pal.WHITE,
                    border: `1px solid ${pal.BORDER_B}`,
                  }}
                />
                <button
                  type="button"
                  onClick={handleNext}
                  className="px-3 py-1.5 text-[10px] font-bold tracking-[0.14em] cursor-pointer"
                  style={{
                    backgroundColor: pal.PRI_GHO,
                    color: pal.PRI,
                    border: `1px solid ${pal.PRI}`,
                  }}
                >
                  {idx + 1 < total ? 'NEXT ->' : 'SUBMIT'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

/**
 * Mark LVIII Confirmation Banner before destructive or sensitive actions
 */
export const ConfirmBanner: React.FC<{
  pal: Palette;
  prompt: ConfirmPromptData;
  onResolve: (approved: boolean) => void;
}> = ({ pal, prompt, onResolve }) => {
  return (
    <div className="fixed bottom-[64px] lg:bottom-[82px] left-1/2 -translate-x-1/2 z-40 w-[420px] max-w-[94vw]">
      <FrameDecorBox pal={pal} className="p-4">
        <div className="text-[11px] font-bold tracking-[0.18em] mb-1.5" style={{ color: pal.AMB }}>
          CONFIRM ACTION · {prompt.title}
        </div>
        <div className="text-[12px] leading-relaxed mb-3" style={{ color: pal.TEXT }}>
          {prompt.detail}
        </div>
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => onResolve(false)}
            className="px-3 py-1.5 text-[10px] font-semibold tracking-[0.14em] cursor-pointer"
            style={{
              backgroundColor: pal.PANEL,
              color: pal.TEXT_MED,
              border: `1px solid ${pal.BORDER}`,
            }}
          >
            CANCEL
          </button>
          <button
            type="button"
            onClick={() => onResolve(true)}
            className="px-3.5 py-1.5 text-[10px] font-bold tracking-[0.14em] cursor-pointer"
            style={{
              backgroundColor: withAlpha(pal.GREEN, 0.14),
              color: pal.GREEN,
              border: `1px solid ${pal.GREEN}`,
            }}
          >
            CONFIRM
          </button>
        </div>
      </FrameDecorBox>
    </div>
  );
};

const DrawerItem: React.FC<{
  pal: Palette;
  label: string;
  sub?: string;
  badge?: string;
  badgeColor?: string;
  disabled?: boolean;
  onClick: () => void;
}> = ({ pal, label, sub, badge, badgeColor, disabled, onClick }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`w-full min-h-[44px] text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
      disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer hover:bg-white/5'
    }`}
    style={{ borderBottom: `1px solid ${withAlpha(pal.PRI, 0.1)}` }}
  >
    <div className="min-w-0">
      <div className="text-[10.5px] font-semibold tracking-[0.14em] truncate" style={{ color: pal.WHITE }}>
        {label}
      </div>
      {sub && (
        <div className="text-[9.5px] truncate" style={{ color: pal.TEXT_DIM }}>
          {sub}
        </div>
      )}
    </div>
    {badge && (
      <span
        className="px-1.5 py-0.5 text-[8.5px] font-bold tracking-[0.12em] shrink-0"
        style={{
          color: badgeColor || pal.PRI,
          backgroundColor: blendHex(badgeColor || pal.PRI, 0.12, pal.BG),
          border: `1px solid ${withAlpha(badgeColor || pal.PRI, 0.45)}`,
        }}
      >
        {badge}
      </span>
    )}
  </button>
);

export const SetupDrawer: React.FC<{
  pal: Palette;
  config: AssistantConfig;
  onOpenOverlay: (ov: ActiveOverlay) => void;
  onToggleAutoStart: () => void;
  onLockHud: () => void;
  onClose: () => void;
}> = ({ pal, config, onOpenOverlay, onToggleAutoStart, onLockHud, onClose }) => {
  return (
    <div className="fixed bottom-[64px] lg:bottom-[68px] left-1/2 -translate-x-1/2 z-30 w-[350px] max-w-[94vw]">
      <FrameDecorBox pal={pal}>
        <div
          className="flex items-center justify-between px-3 py-2.5"
          style={{ borderBottom: `1px solid ${pal.BORDER}`, backgroundColor: withAlpha(pal.PRI, 0.06) }}
        >
          <span className="text-[10px] font-bold tracking-[0.2em]" style={{ color: pal.PRI }}>
            SETUP · SYSTEM CONFIG
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[32px] min-h-[32px] text-[11px] font-bold px-1.5 cursor-pointer flex items-center justify-center"
            style={{ color: pal.TEXT_DIM }}
          >
            ✕
          </button>
        </div>
        <div className="max-h-[64dvh] lg:max-h-[400px] overflow-y-auto hud-scroll">
          <DrawerItem
            pal={pal}
            label="APPEARANCE & LOOK"
            sub="Accent hue, centrepiece, backdrop, motion"
            badge="STYLE"
            onClick={() => {
              onClose();
              onOpenOverlay('appearance');
            }}
          />
          <DrawerItem
            pal={pal}
            label="REMOTE CONTROL"
            sub="Pair phone via QR code or pairing key"
            badge="PAIR"
            onClick={() => {
              onClose();
              onOpenOverlay('remote');
            }}
          />
          <DrawerItem
            pal={pal}
            label="CUSTOMISE ASSISTANT"
            sub={`${config.assistantName} · Voice: ${config.voiceName}`}
            badge="EDIT"
            onClick={() => {
              onClose();
              onOpenOverlay('customize');
            }}
          />
          <DrawerItem
            pal={pal}
            label="AUDIO DEVICES"
            sub="Select browser microphone & speaker"
            badge="DEVICES"
            onClick={() => {
              onClose();
              onOpenOverlay('audio');
            }}
          />
          <DrawerItem
            pal={pal}
            label="MEMORY"
            sub="Facts, preferences & persistent notes"
            badge="OPEN"
            onClick={() => {
              onClose();
              onOpenOverlay('memory');
            }}
          />
          <DrawerItem
            pal={pal}
            label="PLUGINS"
            sub="Built-in & Academy capabilities"
            badge="MANAGE"
            onClick={() => {
              onClose();
              onOpenOverlay('plugins');
            }}
          />
          <DrawerItem
            pal={pal}
            label="PLUGIN SETTINGS"
            sub="Per-plugin options & defaults"
            badge="CONFIG"
            onClick={() => {
              onClose();
              onOpenOverlay('plugin-settings');
            }}
          />
          <DrawerItem
            pal={pal}
            label="ENGINE & PROVIDERS"
            sub={`${config.engineMode.toUpperCase()} · Thinking: ${config.thinkingLevel}`}
            badge="LIVE"
            badgeColor={pal.GREEN}
            onClick={() => {
              onClose();
              onOpenOverlay('providers');
            }}
          />
          <DrawerItem
            pal={pal}
            label="UNLOCK PIN & LOCK HUD"
            sub={config.unlockPin ? 'PIN configured — click to edit or lock' : 'Set a PIN for Mark LVIII Lock Screen'}
            badge={config.unlockPin ? 'SET' : 'NONE'}
            badgeColor={config.unlockPin ? pal.GREEN : pal.AMB}
            onClick={() => {
              onClose();
              onOpenOverlay('pin');
            }}
          />
          {config.unlockPin && (
            <DrawerItem
              pal={pal}
              label="ENGAGE LOCK SCREEN"
              sub="Immediately lock HUD behind security overlay"
              badge="LOCK"
              badgeColor={pal.RED}
              onClick={() => {
                onClose();
                onLockHud();
              }}
            />
          )}
          <DrawerItem
            pal={pal}
            label="AUTO-START LIVE LINK"
            sub="Connect voice session on HUD load"
            badge={config.autoStartEnabled ? 'ON' : 'OFF'}
            badgeColor={config.autoStartEnabled ? pal.GREEN : pal.TEXT_DIM}
            onClick={onToggleAutoStart}
          />
          <div className="p-2.5">
            <PWAInstallButton pal={pal} />
          </div>
        </div>
      </FrameDecorBox>
    </div>
  );
};

export const ControlsDrawer: React.FC<{
  pal: Palette;
  config: AssistantConfig;
  cameraOn: boolean;
  muted: boolean;
  onToggleFullscreen: () => void;
  onToggleMorningBrief: () => void;
  onToggleWakeWord: () => void;
  onTogglePushToTalk: () => void;
  onCycleHudStyle: () => void;
  onCycleVoice: () => void;
  onToggleEngine: () => void;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onToggleVoice: () => void;
  onClose: () => void;
}> = ({
  pal,
  config,
  cameraOn,
  muted,
  onToggleFullscreen,
  onToggleMorningBrief,
  onToggleWakeWord,
  onTogglePushToTalk,
  onCycleHudStyle,
  onCycleVoice,
  onToggleEngine,
  onToggleCamera,
  onToggleMute,
  onToggleVoice,
  onClose,
}) => {
  const styleLabel: Record<HudStyle, string> = {
    pulse: 'PULSE CORE',
    deck: 'ARC DECK',
    face: '3D FACE',
    core: '3D REACTOR',
  };

  return (
    <div className="fixed bottom-[64px] lg:bottom-[68px] left-1/2 -translate-x-1/2 z-30 w-[350px] max-w-[94vw]">
      <FrameDecorBox pal={pal}>
        <div
          className="flex items-center justify-between px-3 py-2.5"
          style={{ borderBottom: `1px solid ${pal.BORDER}`, backgroundColor: withAlpha(pal.PRI, 0.06) }}
        >
          <span className="text-[10px] font-bold tracking-[0.2em]" style={{ color: pal.PRI }}>
            CONTROLS · EVERYDAY SWITCHES
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[32px] min-h-[32px] text-[11px] font-bold px-1.5 cursor-pointer flex items-center justify-center"
            style={{ color: pal.TEXT_DIM }}
          >
            ✕
          </button>
        </div>
        <div className="max-h-[64dvh] lg:max-h-[380px] overflow-y-auto hud-scroll">
          <DrawerItem
            pal={pal}
            label="MICROPHONE [F4]"
            sub="Toggle Live voice capture"
            badge={muted ? 'MUTED' : 'LIVE'}
            badgeColor={muted ? pal.MUTED_C : pal.GREEN}
            onClick={onToggleMute}
          />
          <DrawerItem
            pal={pal}
            label="VOICE REPLY"
            sub="Speak text & Live responses aloud"
            badge={config.voiceEnabled ? 'ON' : 'OFF'}
            badgeColor={config.voiceEnabled ? pal.GREEN : pal.TEXT_DIM}
            onClick={onToggleVoice}
          />
          <DrawerItem
            pal={pal}
            label="VOICE PROFILE"
            sub={VOICE_META[config.voiceName]?.tag || 'Switch voice'}
            badge={config.voiceName.toUpperCase()}
            badgeColor={config.voiceName === 'Zephyr' ? pal.ACC2 : pal.PRI}
            onClick={onCycleVoice}
          />
          <DrawerItem
            pal={pal}
            label="AI ENGINE PROVIDER"
            sub="Toggle between Gemini & Groq Fast Talk"
            badge={config.engineMode === 'groq' ? 'GROQ' : 'GEMINI'}
            badgeColor={config.engineMode === 'groq' ? pal.ACC2 : pal.GREEN}
            onClick={onToggleEngine}
          />
          <DrawerItem
            pal={pal}
            label="CENTREPIECE"
            sub="Cycle Arc Core / 3D Face / 3D Reactor"
            badge={styleLabel[config.hudStyle]}
            onClick={onCycleHudStyle}
          />
          <DrawerItem
            pal={pal}
            label="CAMERA VISION"
            sub="Stream 1 FPS frames to Gemini Live"
            badge={cameraOn ? 'ON' : 'OFF'}
            badgeColor={cameraOn ? pal.GREEN : pal.TEXT_DIM}
            onClick={onToggleCamera}
          />
          <DrawerItem
            pal={pal}
            label="WAKE WORD"
            sub={`Listen for "Hey ${config.assistantName}" when muted`}
            badge={config.wakeWordEnabled ? 'ON' : 'OFF'}
            badgeColor={config.wakeWordEnabled ? pal.GREEN : pal.TEXT_DIM}
            onClick={onToggleWakeWord}
          />
          <DrawerItem
            pal={pal}
            label="PUSH-TO-TALK"
            sub="Hold Spacebar (when not typing) to unmute"
            badge={config.pushToTalkEnabled ? 'ON' : 'OFF'}
            badgeColor={config.pushToTalkEnabled ? pal.GREEN : pal.TEXT_DIM}
            onClick={onTogglePushToTalk}
          />
          <DrawerItem
            pal={pal}
            label="MORNING BRIEF"
            sub="Daily weather + active task summary routine"
            badge={config.morningBriefEnabled ? 'ON' : 'OFF'}
            badgeColor={config.morningBriefEnabled ? pal.GREEN : pal.TEXT_DIM}
            onClick={onToggleMorningBrief}
          />
          <DrawerItem
            pal={pal}
            label="FULLSCREEN [F11]"
            sub="Expand HUD across viewport"
            badge="TOGGLE"
            onClick={() => {
              onToggleFullscreen();
              onClose();
            }}
          />
        </div>
      </FrameDecorBox>
    </div>
  );
};
