import React, { useState } from 'react';
import { resolvePalColor, withAlpha, type Palette } from '../lib/theme';
import type { BackgroundTask, LookSettings, RoutineItem, SystemMetrics } from '../lib/types';
import { HoloPanel } from './HoloPanel';

const RingGauge: React.FC<{
  label: string;
  value: number;
  display: string;
  pal: Palette;
}> = ({ label, value, display, pal }) => {
  const pct = Math.max(0, Math.min(100, value));
  const hotCol = pct >= 85 ? pal.AMB : pal.PRI;
  const r = 24;
  const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;

  return (
    <div className="flex flex-col items-center justify-center py-0.5">
      <div className="relative w-[62px] h-[62px] flex items-center justify-center">
        <svg width="62" height="62" viewBox="0 0 62 62" className="-rotate-90">
          <circle
            cx="31"
            cy="31"
            r={r}
            fill="none"
            stroke={withAlpha(pal.PRI, 0.14)}
            strokeWidth="4.5"
          />
          <circle
            cx="31"
            cy="31"
            r={r}
            fill="none"
            stroke={display === 'N/A' ? pal.TEXT_DIM : hotCol}
            strokeWidth="4.5"
            strokeDasharray={`${dash} ${circ}`}
            strokeLinecap="round"
            style={{
              filter: display !== 'N/A' ? `drop-shadow(0 0 4px ${withAlpha(hotCol, 0.65)})` : undefined,
              transition: 'stroke-dasharray 0.35s ease',
            }}
          />
        </svg>
        <span
          className="absolute font-hud-mono text-[11px] font-semibold"
          style={{ color: display === 'N/A' ? pal.TEXT_DIM : pal.WHITE }}
        >
          {display}
        </span>
      </div>
      <span
        className="text-[8.5px] font-semibold tracking-[0.16em] -mt-0.5"
        style={{ color: pal.TEXT_DIM }}
      >
        {label}
      </span>
    </div>
  );
};

const Sparkline: React.FC<{ samples: number[]; pal: Palette }> = ({ samples, pal }) => {
  const w = 200;
  const h = 48;
  const maxVal = Math.max(0.25, ...samples);
  const pts = samples.map((v, i) => {
    const x = (i / Math.max(1, samples.length - 1)) * w;
    const y = h - 4 - (v / maxVal) * (h - 10);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const areaPts = `0,${h} ${pts.join(' ')} ${w},${h}`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[46px]" preserveAspectRatio="none">
      <defs>
        <linearGradient id="netSparkFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={pal.PRI} stopOpacity="0.32" />
          <stop offset="100%" stopColor={pal.PRI} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <polygon points={areaPts} fill="url(#netSparkFill)" />
      <polyline points={pts.join(' ')} fill="none" stroke={pal.PRI} strokeWidth="1.6" />
    </svg>
  );
};

const DataRow: React.FC<{
  label: string;
  value: string;
  colorKey?: string;
  pal: Palette;
}> = ({ label, value, colorKey, pal }) => {
  const col = colorKey ? resolvePalColor(pal, colorKey) : pal.TEXT;
  return (
    <div className="flex items-center h-[20px] gap-1.5 text-[10px]">
      <span
        className="font-semibold tracking-[0.12em] shrink-0"
        style={{ color: pal.TEXT_DIM }}
      >
        {label}
      </span>
      <span
        className="flex-1 border-b border-dotted translate-y-[2px]"
        style={{ borderColor: withAlpha(pal.PRI, 0.22) }}
      />
      <span className="font-hud-mono text-[10.5px] font-medium truncate max-w-[110px]" style={{ color: col }}>
        {value}
      </span>
    </div>
  );
};

export interface LeftModulesProps {
  pal: Palette;
  look: LookSettings;
  metrics: SystemMetrics;
  netSamples: number[];
  engineLabel: string;
  voiceName: string;
  tasks: BackgroundTask[];
  routines: RoutineItem[];
  onInspectTask: (task: BackgroundTask) => void;
  onInspectRoutine: (routine: RoutineItem) => void;
  onToggleRoutine: (id: string) => void;
  onQuickAction: (actionId: string) => void;
  className?: string;
  panelRefs: {
    systems: React.RefObject<HTMLDivElement | null>;
    windows: React.RefObject<HTMLDivElement | null>;
    network: React.RefObject<HTMLDivElement | null>;
    status: React.RefObject<HTMLDivElement | null>;
    tasks: React.RefObject<HTMLDivElement | null>;
  };
}

const QUICK_APPS: Array<{ id: string; label: string; tip: string }> = [
  { id: 'search', label: 'WEB SEARCH', tip: 'Run a grounded web search' },
  { id: 'weather', label: 'WEATHER', tip: 'Check live weather forecast' },
  { id: 'code', label: 'DEV AGENT', tip: 'Open coding & dev task prompt' },
  { id: 'quiz', label: 'QUIZ BOARD', tip: 'Start an interactive HUD quiz' },
  { id: 'brief', label: 'BRIEFING', tip: 'Run morning briefing now' },
  { id: 'remote', label: 'REMOTE LINK', tip: 'Pair phone remote dashboard' },
];

export const LeftModules: React.FC<LeftModulesProps> = ({
  pal,
  look,
  metrics,
  netSamples,
  engineLabel,
  voiceName,
  tasks,
  routines,
  onInspectTask,
  onInspectRoutine,
  onToggleRoutine,
  onQuickAction,
  className,
  panelRefs,
}) => {
  const [showRoutines, setShowRoutines] = useState(false);

  const anyVisible =
    look.modules.systems ||
    look.modules.windows ||
    look.modules.network ||
    look.modules.status ||
    look.modules.tasks;

  if (!anyVisible) return null;

  const netRate =
    metrics.netMbps < 1
      ? `${Math.round(metrics.netMbps * 1024)} KB/s`
      : `${metrics.netMbps.toFixed(1)} MB/s`;

  const uptimeH = Math.floor(metrics.uptimeSeconds / 3600);
  const uptimeM = Math.floor((metrics.uptimeSeconds % 3600) / 60);
  const uptimeStr = `${String(uptimeH).padStart(2, '0')}:${String(uptimeM).padStart(2, '0')}`;

  const activeTasks = tasks.filter((t) =>
    ['running', 'waiting_quota', 'queued', 'scheduled'].includes(t.status)
  );
  const enabledRoutines = routines.filter((r) => r.enabled).length;

  const taskDotColor = (st: BackgroundTask['status']) => {
    switch (st) {
      case 'running':
        return pal.PRI;
      case 'done':
        return pal.GREEN;
      case 'failed':
        return pal.RED;
      case 'waiting_quota':
        return pal.ACC;
      case 'scheduled':
        return pal.ACC2;
      default:
        return pal.TEXT_DIM;
    }
  };

  return (
    <aside className={className || 'w-[228px] xl:w-[244px] shrink-0 flex flex-col gap-2.5 min-h-0 z-10'}>
      {look.modules.systems && (
        <HoloPanel
          panelRef={panelRefs.systems}
          title="SYSTEMS"
          code="LIVE"
          side="left"
          index={1}
          pal={pal}
          look={look}
        >
          <div className="grid grid-cols-2 gap-1">
            <RingGauge label="CPU" value={metrics.cpu} display={`${Math.round(metrics.cpu)}%`} pal={pal} />
            <RingGauge label="MEM" value={metrics.mem} display={`${Math.round(metrics.mem)}%`} pal={pal} />
            <RingGauge
              label="GPU"
              value={metrics.gpu >= 0 ? metrics.gpu : 0}
              display={metrics.gpu >= 0 ? `${Math.round(metrics.gpu)}%` : 'N/A'}
              pal={pal}
            />
            <RingGauge
              label="DISK"
              value={metrics.disk}
              display={`${Math.round(metrics.disk)}%`}
              pal={pal}
            />
          </div>
        </HoloPanel>
      )}

      {look.modules.windows && (
        <HoloPanel
          panelRef={panelRefs.windows}
          title="DECK MODULES"
          side="left"
          index={2}
          pal={pal}
          look={look}
        >
          <div className="grid grid-cols-2 gap-1.5">
            {QUICK_APPS.map((app) => (
              <button
                key={app.id}
                type="button"
                title={app.tip}
                onClick={() => onQuickAction(app.id)}
                className="min-h-[36px] lg:h-[28px] lg:min-h-0 px-2 text-[9.5px] lg:text-[9px] font-semibold tracking-[0.11em] truncate cursor-pointer transition-colors"
                style={{
                  color: pal.WHITE,
                  backgroundColor: withAlpha(pal.PRI, 0.05),
                  border: `1px solid ${pal.BORDER_B}`,
                }}
              >
                {app.label}
              </button>
            ))}
          </div>
        </HoloPanel>
      )}

      {look.modules.network && (
        <HoloPanel
          panelRef={panelRefs.network}
          title="NETWORK"
          code={netRate}
          side="left"
          index={3}
          pal={pal}
          look={look}
        >
          <Sparkline samples={netSamples} pal={pal} />
        </HoloPanel>
      )}

      {look.modules.status && (
        <HoloPanel
          panelRef={panelRefs.status}
          title="STATUS"
          side="left"
          index={4}
          pal={pal}
          look={look}
        >
          <div className="flex flex-col">
            <DataRow label="UPTIME" value={uptimeStr} colorKey="GREEN" pal={pal} />
            <DataRow
              label="CPU TEMP"
              value={metrics.temp >= 0 ? `${Math.round(metrics.temp)} °C` : 'N/A'}
              pal={pal}
            />
            <DataRow label="PROCESSES" value={String(metrics.processes)} pal={pal} />
            <DataRow label="NETWORK" value={netRate} pal={pal} />
            <DataRow label="PLATFORM" value={metrics.platform} pal={pal} />
            <DataRow label="ENGINE" value={engineLabel} colorKey="PRI" pal={pal} />
            <DataRow label="VOICE" value={voiceName.toUpperCase()} pal={pal} />
          </div>
        </HoloPanel>
      )}

      {look.modules.tasks && (
        <HoloPanel
          panelRef={panelRefs.tasks}
          title={showRoutines ? 'ROUTINES' : 'TASKS'}
          code={
            showRoutines
              ? routines.length
                ? `${enabledRoutines} ON`
                : ''
              : activeTasks.length
              ? `${activeTasks.length} ACTIVE`
              : ''
          }
          side="left"
          index={5}
          pal={pal}
          look={look}
          className="flex-1 min-h-[110px]"
          headerRight={
            <button
              type="button"
              onClick={() => setShowRoutines((v) => !v)}
              className="h-5 px-2 text-[9px] font-semibold tracking-[0.12em] cursor-pointer"
              style={{
                backgroundColor: pal.PANEL,
                color: pal.TEXT_MED,
                border: `1px solid ${pal.BORDER}`,
                borderLeft: `2.5px solid ${pal.BORDER_A}`,
              }}
            >
              {showRoutines ? 'TASKS' : 'ROUTINES'}
            </button>
          }
        >
          <div className="flex-1 overflow-y-auto hud-scroll pr-1 flex flex-col gap-1.5">
            {!showRoutines ? (
              tasks.length === 0 ? (
                <div className="text-[10.5px] leading-snug" style={{ color: pal.TEXT_DIM }}>
                  No background tasks yet.
                </div>
              ) : (
                tasks.slice(0, 6).map((t) => {
                  const col = taskDotColor(t.status);
                  const frac =
                    t.status === 'done'
                      ? 100
                      : Math.min(100, (t.usedSeconds / Math.max(1, t.budgetMinutes * 60)) * 100);
                  const lastEv = t.events[t.events.length - 1]?.text || '';
                  const stText =
                    t.status === 'running'
                      ? `${Math.floor(t.usedSeconds / 60)}/${t.budgetMinutes}m`
                      : t.status.toUpperCase();
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onInspectTask(t)}
                      className="text-left p-1.5 cursor-pointer hover:bg-white/5 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: col }} />
                          <span className="text-[11px] font-semibold truncate" style={{ color: pal.WHITE }}>
                            {t.title}
                          </span>
                        </div>
                        <span className="font-hud-mono text-[9.5px] shrink-0" style={{ color: col }}>
                          {stText}
                        </span>
                      </div>
                      <div className="ml-3 mt-1 h-[3px] w-[calc(100%-12px)]" style={{ backgroundColor: withAlpha(pal.PRI, 0.14) }}>
                        <div className="h-full" style={{ width: `${frac}%`, backgroundColor: col }} />
                      </div>
                      {lastEv && (
                        <div className="ml-3 mt-0.5 text-[10px] truncate" style={{ color: pal.TEXT_DIM }}>
                          {lastEv}
                        </div>
                      )}
                    </button>
                  );
                })
              )
            ) : routines.length === 0 ? (
              <div className="text-[10.5px] leading-snug" style={{ color: pal.TEXT_DIM }}>
                No routines yet. Ask for one by voice — &ldquo;every weekday at 08:30, tell me the weather&rdquo;.
              </div>
            ) : (
              routines.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 p-1.5 hover:bg-white/5 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onInspectRoutine(r)}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="text-[11px] font-semibold truncate" style={{ color: pal.WHITE }}>
                      {r.name}
                    </div>
                    <div className="text-[10px] truncate" style={{ color: pal.TEXT_DIM }}>
                      {r.schedule}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleRoutine(r.id)}
                    className="px-2 py-0.5 text-[9px] font-bold tracking-[0.1em] cursor-pointer shrink-0"
                    style={{
                      color: r.enabled ? pal.GREEN : pal.TEXT_DIM,
                      border: `1px solid ${r.enabled ? pal.GREEN_D : pal.BORDER}`,
                      backgroundColor: r.enabled ? pal.PANEL2 : pal.PANEL,
                    }}
                  >
                    {r.enabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              ))
            )}
          </div>
        </HoloPanel>
      )}
    </aside>
  );
};
