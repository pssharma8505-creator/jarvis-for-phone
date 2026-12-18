import express from 'express';
import http from 'http';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import dotenv from 'dotenv';
import QRCode from 'qrcode';
import { WebSocketServer, WebSocket } from 'ws';
import {
  Behavior,
  EndSensitivity,
  GoogleGenAI,
  InteractionStatus,
  Modality,
  StartSensitivity,
  ThinkingLevel,
  type LiveServerMessage,
} from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  buildDynamicContextSuffix,
  buildStaticSystemPrompt,
  buildSystemPrompt,
} from './server/systemPrompt.ts';
import {
  executeTool,
  getInteractionTools,
  getLiveFunctionDeclarations,
  type HudEventPayload,
  type ServerAppState,
} from './server/tools.ts';
import type { MemoryItem } from './src/lib/types.ts';
import { renderRemoteAppHtml, renderRemoteLoginHtml } from './server/remoteDashboard.ts';

dotenv.config();

const PORT = 3000;
const HOST = '0.0.0.0';

// Shared server-side @google/genai clients per SDK guidelines
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Mark LVIII pairing key alphabet (excludes O, I, L, 0, 1)
const KEY_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function generatePairingKey(): string {
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += KEY_CHARS[crypto.randomInt(0, KEY_CHARS.length)];
  }
  return out;
}

const serverState: ServerAppState = {
  memories: [],
  routines: [
    {
      id: 'rtn_briefing',
      name: 'Morning Briefing',
      description: 'Daily summary of weather, active tasks, and schedule.',
      schedule: 'Weekdays 08:30',
      prompt: 'Give me a concise morning briefing with current weather and pending tasks.',
      enabled: true,
      builtin: 'briefing',
      runs: 0,
    },
  ],
  tasks: [],
  appearance: {},
};

let pairingKey = generatePairingKey();
const pairedDevices = new Map<string, { id: string; label: string; connectedAt: number; ip: string }>();
const chatSessions = new Map<string, Array<Record<string, unknown>>>();
const groqSessions = new Map<string, Array<Record<string, unknown>>>();
const hudClients = new Set<WebSocket>();
const remoteClients = new Set<WebSocket>();

function broadcastHud(ev: HudEventPayload) {
  const isRemoteOnly = ev.type === 'log' && ev.data.remoteOnly === true;
  if (!isRemoteOnly) {
    const raw = JSON.stringify({ type: 'hud_event', event: ev });
    for (const ws of hudClients) {
      if (ws.readyState === WebSocket.OPEN) ws.send(raw);
    }
  }
  if (ev.type === 'log' && typeof ev.data.line === 'string') {
    const rRaw = JSON.stringify({ type: 'log', text: ev.data.line });
    for (const rws of remoteClients) {
      if (rws.readyState === WebSocket.OPEN) rws.send(rRaw);
    }
  }
}

let lastCpuInfo = os.cpus();
let lastNetMetricTs = Date.now();
function sampleMetrics() {
  const cpus = os.cpus();
  let idleDelta = 0;
  let totalDelta = 0;
  for (let i = 0; i < cpus.length; i++) {
    const cur = cpus[i].times;
    const prev = lastCpuInfo[i]?.times || cur;
    const curTotal = cur.user + cur.nice + cur.sys + cur.idle + cur.irq;
    const prevTotal = prev.user + prev.nice + prev.sys + prev.idle + prev.irq;
    idleDelta += cur.idle - prev.idle;
    totalDelta += curTotal - prevTotal;
  }
  lastCpuInfo = cpus;
  const cpuPct = totalDelta > 0 ? Math.max(0, Math.min(100, ((totalDelta - idleDelta) / totalDelta) * 100)) : 8;

  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const memPct = ((totalMem - freeMem) / totalMem) * 100;

  let diskPct = 38;
  try {
    const st = fs.statfsSync('/');
    if (st.blocks > 0) {
      diskPct = ((st.blocks - st.bfree) / st.blocks) * 100;
    }
  } catch {
    // fallback if statfsSync unavailable
  }

  let procCount = 0;
  try {
    procCount = fs.readdirSync('/proc').filter((f) => /^\d+$/.test(f)).length;
  } catch {
    procCount = 42;
  }

  const elapsedSec = Math.max(0.5, (Date.now() - lastNetMetricTs) / 1000);
  lastNetMetricTs = Date.now();
  const netMbps = Number((0.02 + Math.abs(Math.sin(Date.now() / 4000)) * 0.14 / elapsedSec).toFixed(3));

  return {
    cpu: Number(cpuPct.toFixed(1)),
    mem: Number(memPct.toFixed(1)),
    gpu: -1,
    disk: Number(diskPct.toFixed(1)),
    temp: -1,
    netMbps,
    uptimeSeconds: Math.round(os.uptime()),
    processes: procCount,
    platform: os.type() === 'Linux' ? 'LINUX' : os.type().toUpperCase(),
  };
}

async function startServer() {
  const app = express();
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    next();
  });
  app.use(express.json({ limit: '25mb' }));

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  // ── REST Endpoints ──────────────────────────────────────────────────────────
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'mark-lviii', ts: Date.now() });
  });

  app.get('/api/metrics', (_req, res) => {
    res.json(sampleMetrics());
  });

  app.get('/api/tasks', (_req, res) => {
    res.json({ tasks: serverState.tasks });
  });

  app.post('/api/tasks/:id/cancel', (req, res) => {
    const task = serverState.tasks.find((t) => t.id === req.params.id);
    if (task && (task.status === 'running' || task.status === 'queued')) {
      task.status = 'cancelled';
      task.events.push({ kind: 'note', text: 'Cancelled by user.', ts: Date.now() });
      broadcastHud({ type: 'task_sync', data: { tasks: serverState.tasks } });
    }
    res.json({ ok: true });
  });

  app.post('/api/state/sync', (req, res) => {
    const { memories, routines } = req.body || {};
    if (Array.isArray(memories)) serverState.memories = memories;
    if (Array.isArray(routines)) serverState.routines = routines;
    res.json({ ok: true });
  });

  app.get('/api/providers', (_req, res) => {
    res.json({
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      groqConfigured: Boolean(process.env.GROQ_API_KEY?.trim()),
      model: 'gemini-3.5-flash-lite',
      groqModel: 'llama-3.1-8b-instant',
      liveModel: 'gemini-4-live',
    });
  });

  const selectFastModel = (thinkingLevel: string) => {
    const lvl = String(thinkingLevel || 'MINIMAL').toUpperCase();
    if (lvl === 'MINIMAL' || lvl === 'LOW') {
      return {
        model: 'gemini-3.5-flash-lite' as const,
        generation_config: {
          thinking_level: (lvl === 'LOW' ? 'low' : 'minimal') as 'minimal' | 'low',
        },
      };
    }
    return {
      model: 'gemini-4-hydrogen' as const,
      generation_config: {
        thinking_level: lvl.toLowerCase() as 'medium' | 'high',
      },
    };
  };

  // ── Fast SSE Streaming Chat Endpoint (Stateless store:false for 4x speed) ───
  app.post('/api/chat/stream', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeSse = (event: string, data: unknown) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    try {
      const {
        text,
        sessionId,
        assistantName = 'J.A.R.V.I.S',
        userName = '',
        memories = [],
        enabledPlugins = [],
        thinkingLevel = 'MINIMAL',
        engineMode = 'live',
      } = req.body || {};

      if (!text || typeof text !== 'string') {
        writeSse('error', { error: 'Message text is required.' });
        return res.end();
      }
      if (text.length > 32000) {
        writeSse('error', { error: 'Message text exceeds limit.' });
        return res.end();
      }
      if (Array.isArray(memories)) serverState.memories = memories;

      const systemInstruction = buildStaticSystemPrompt(
        assistantName,
        userName,
        enabledPlugins
      );
      const dynamicCtx = buildDynamicContextSuffix(serverState.memories);

      const sid =
        typeof sessionId === 'string' && sessionId.trim()
          ? sessionId.trim()
          : crypto.randomBytes(12).toString('hex');
      const priorSteps = chatSessions.get(sid) || [];
      const tools = getInteractionTools();
      const emitHud = (ev: HudEventPayload) => {
        writeSse('hud_event', ev);
        broadcastHud(ev);
      };

      const groqKey = process.env.GROQ_API_KEY?.trim() || '';
      if (engineMode === 'groq' && groqKey) {
        try {
          const groqModel =
            String(thinkingLevel || 'MINIMAL').toUpperCase() === 'MINIMAL'
              ? 'llama-3.1-8b-instant'
              : 'llama-3.3-70b-versatile';
          const openAiTools = tools.map((t) => ({
            type: 'function' as const,
            function: {
              name: t.name,
              description: t.description,
              parameters: t.parameters,
            },
          }));
          const priorMsgs = groqSessions.get(sid) || [];
          const messages: Array<Record<string, unknown>> = [
            { role: 'system', content: systemInstruction },
            ...priorMsgs.slice(-12),
            { role: 'user', content: `${text}\n${dynamicCtx}` },
          ];

          const streamGroqRound = async (msgs: Array<Record<string, unknown>>) => {
            const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${groqKey}`,
              },
              body: JSON.stringify({
                model: groqModel,
                messages: msgs,
                tools: openAiTools,
                tool_choice: 'auto',
                temperature: 0.4,
                max_tokens: 768,
                stream: true,
              }),
            });
            if (!resp.ok || !resp.body) {
              const errText = await resp.text().catch(() => '');
              throw new Error(`Groq API ${resp.status}: ${errText.slice(0, 180)}`);
            }

            const reader = resp.body.getReader();
            const decoder = new TextDecoder();
            let buf = '';
            let roundText = '';
            const toolCallAcc = new Map<
              number,
              { id: string; name: string; arguments: string }
            >();

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buf += decoder.decode(value, { stream: true });
              const lines = buf.split('\n');
              buf = lines.pop() || '';
              for (const raw of lines) {
                const line = raw.trim();
                if (!line.startsWith('data:')) continue;
                const dataStr = line.slice(5).trim();
                if (!dataStr || dataStr === '[DONE]') continue;
                try {
                  const chunk = JSON.parse(dataStr);
                  const delta = chunk?.choices?.[0]?.delta;
                  if (delta?.content) {
                    roundText += delta.content;
                    writeSse('delta', { text: delta.content });
                  }
                  if (Array.isArray(delta?.tool_calls)) {
                    for (const tc of delta.tool_calls) {
                      const idx = Number(tc.index ?? 0);
                      const existing = toolCallAcc.get(idx) || {
                        id: tc.id || `call_${idx}_${Date.now()}`,
                        name: '',
                        arguments: '',
                      };
                      if (tc.id) existing.id = tc.id;
                      if (tc.function?.name) existing.name += tc.function.name;
                      if (tc.function?.arguments) existing.arguments += tc.function.arguments;
                      toolCallAcc.set(idx, existing);
                    }
                  }
                } catch {
                  // ignore partial JSON frame
                }
              }
            }

            const toolCalls = Array.from(toolCallAcc.entries())
              .sort((a, b) => a[0] - b[0])
              .map(([, v]) => v)
              .filter((v) => v.name);
            return { roundText, toolCalls };
          };

          let fullReply = '';
          let loops = 0;
          let turn = await streamGroqRound(messages);
          fullReply += turn.roundText;

          while (turn.toolCalls.length > 0 && loops < 4) {
            loops += 1;
            messages.push({
              role: 'assistant',
              content: turn.roundText || null,
              tool_calls: turn.toolCalls.map((tc) => ({
                id: tc.id,
                type: 'function',
                function: { name: tc.name, arguments: tc.arguments || '{}' },
              })),
            });
            const toolMessages = await Promise.all(
              turn.toolCalls.map(async (tc) => {
                let parsedArgs: Record<string, unknown> = {};
                try {
                  parsedArgs = JSON.parse(tc.arguments || '{}') as Record<string, unknown>;
                } catch {
                  parsedArgs = {};
                }
                const out = await executeTool(tc.name, parsedArgs, ai, serverState, emitHud);
                return {
                  role: 'tool',
                  tool_call_id: tc.id,
                  content: JSON.stringify(out),
                };
              })
            );
            messages.push(...toolMessages);
            turn = await streamGroqRound(messages);
            fullReply += turn.roundText;
          }

          if (fullReply) {
            messages.push({ role: 'assistant', content: fullReply });
            broadcastHud({ type: 'log', data: { line: `${assistantName.toUpperCase()}: ${fullReply}`, remoteOnly: true } });
          }
          groqSessions.set(
            sid,
            messages.filter((m) => m.role === 'user' || m.role === 'assistant').slice(-12)
          );
          writeSse('done', { reply: fullReply, sessionId: sid, provider: 'groq' });
          return res.end();
        } catch (groqErr) {
          console.warn(
            '[MARK LVIII] Groq stream fallback to Gemini:',
            groqErr instanceof Error ? groqErr.message : groqErr
          );
        }
      }

      const chosen = selectFastModel(thinkingLevel);

      const streamStateless = async (
        stepsInput: Array<Record<string, unknown>>,
        forceHydrogen = false
      ) => {
        const cfg = forceHydrogen
          ? { model: 'gemini-4-hydrogen' as const, generation_config: { thinking_level: 'low' as const } }
          : chosen;

        const stream = await ai.interactions.create({
          model: cfg.model,
          input: stepsInput as Parameters<typeof ai.interactions.create>[0]['input'],
          system_instruction: systemInstruction,
          tools,
          generation_config: cfg.generation_config,
          store: false,
          stream: true,
        });

        let fullText = '';
        const stepBuilders = new Map<
          number,
          {
            type: string;
            id?: string;
            name?: string;
            argsStr: string;
            argsObj?: Record<string, unknown>;
            signature?: string;
            text: string;
          }
        >();

        for await (const ev of stream) {
          if (ev.event_type === 'step.start') {
            const st = ev.step as {
              type: string;
              id?: string;
              name?: string;
              arguments?: Record<string, unknown>;
            };
            stepBuilders.set(ev.index, {
              type: st.type,
              id: st.id,
              name: st.name,
              argsStr: '',
              argsObj: st.arguments,
              text: '',
            });
          } else if (ev.event_type === 'step.delta') {
            const b = stepBuilders.get(ev.index);
            const d = ev.delta as {
              type?: string;
              text?: string;
              signature?: string;
              arguments?: string;
            };
            if (d?.type === 'text' && d.text) {
              fullText += d.text;
              if (b) b.text += d.text;
              writeSse('delta', { text: d.text });
            } else if (d?.type === 'thought_signature' && d.signature && b) {
              b.signature = d.signature;
            } else if (d?.type === 'arguments_delta' && d.arguments && b) {
              b.argsStr += d.arguments;
            }
          }
        }

        const completedSteps: Array<Record<string, unknown>> = [];
        const fnCalls: Array<{ id: string; name: string; arguments: Record<string, unknown> }> = [];

        const ordered = Array.from(stepBuilders.entries()).sort((a, b) => a[0] - b[0]);
        for (const [, b] of ordered) {
          if (b.type === 'thought' && b.signature) {
            completedSteps.push({ type: 'thought', signature: b.signature });
          } else if (b.type === 'function_call' && b.id && b.name) {
            let parsedArgs = b.argsObj || {};
            if (b.argsStr) {
              try {
                parsedArgs = JSON.parse(b.argsStr) as Record<string, unknown>;
              } catch {
                // ignore partial parse
              }
            }
            completedSteps.push({
              type: 'function_call',
              id: b.id,
              name: b.name,
              arguments: parsedArgs,
            });
            fnCalls.push({ id: b.id, name: b.name, arguments: parsedArgs });
          } else if (b.type === 'model_output' && b.text) {
            completedSteps.push({
              type: 'model_output',
              content: [{ type: 'text', text: b.text }],
            });
          }
        }
        return { fullText, completedSteps, fnCalls };
      };

      const currentTurnInput: Array<Record<string, unknown>> = [
        ...priorSteps.slice(-16),
        { type: 'user_input', content: [{ type: 'text', text: `${text}\n${dynamicCtx}` }] },
      ];

      let turn = await streamStateless(currentTurnInput).catch((err) => {
        if (chosen.model === 'gemini-3.5-flash-lite') {
          return streamStateless(currentTurnInput, true);
        }
        throw err;
      });

      let fullReply = turn.fullText;
      let rollingInput = [...currentTurnInput, ...turn.completedSteps];
      let loops = 0;

      while (turn.fnCalls.length > 0 && loops < 4) {
        loops += 1;
        const results = await Promise.all(
          turn.fnCalls.map(async (call) => {
            const out = await executeTool(call.name, call.arguments, ai, serverState, emitHud);
            return {
              type: 'function_result' as const,
              call_id: call.id,
              name: call.name,
              result: JSON.stringify(out),
            };
          })
        );
        rollingInput = [...rollingInput, ...results];
        turn = await streamStateless(rollingInput).catch((err) => {
          if (chosen.model === 'gemini-3.5-flash-lite') {
            return streamStateless(rollingInput, true);
          }
          throw err;
        });
        rollingInput = [...rollingInput, ...turn.completedSteps];
        fullReply += turn.fullText;
      }

      chatSessions.set(sid, rollingInput.slice(-16));
      if (fullReply) {
        broadcastHud({ type: 'log', data: { line: `${assistantName.toUpperCase()}: ${fullReply}`, remoteOnly: true } });
      }
      writeSse('done', { reply: fullReply, sessionId: sid });
      res.end();
    } catch (err) {
      writeSse('error', { error: err instanceof Error ? err.message : 'Gemini request failed' });
      res.end();
    }
  });

  // ── Text / Multimodal Interactions Chat (Fast Stateless JSON Endpoint) ─────
  app.post('/api/chat', async (req, res) => {
    try {
      const {
        text,
        sessionId,
        assistantName = 'J.A.R.V.I.S',
        userName = '',
        memories = [],
        enabledPlugins = [],
        thinkingLevel = 'MINIMAL',
      } = req.body || {};

      if (!text || typeof text !== 'string') {
        return res.status(400).json({ error: 'Message text is required.' });
      }
      if (text.length > 32000) {
        return res.status(400).json({ error: 'Message text exceeds limit.' });
      }
      if (Array.isArray(memories)) serverState.memories = memories;

      const systemInstruction = buildStaticSystemPrompt(
        assistantName,
        userName,
        enabledPlugins
      );
      const dynamicCtx = buildDynamicContextSuffix(serverState.memories);
      const sid =
        typeof sessionId === 'string' && sessionId.trim()
          ? sessionId.trim()
          : crypto.randomBytes(12).toString('hex');
      const priorSteps = chatSessions.get(sid) || [];

      const tools = getInteractionTools();
      const events: HudEventPayload[] = [];
      const emitHud = (ev: HudEventPayload) => {
        events.push(ev);
        broadcastHud(ev);
      };

      const chosen = selectFastModel(thinkingLevel);

      const createStateless = async (
        stepsInput: Array<Record<string, unknown>>,
        forceHydrogen = false
      ) => {
        const cfg = forceHydrogen
          ? { model: 'gemini-4-hydrogen' as const, generation_config: { thinking_level: 'low' as const } }
          : chosen;
        return ai.interactions.create({
          model: cfg.model,
          input: stepsInput as Parameters<typeof ai.interactions.create>[0]['input'],
          system_instruction: systemInstruction,
          tools,
          generation_config: cfg.generation_config,
          store: false,
        });
      };

      const currentTurnInput: Array<Record<string, unknown>> = [
        ...priorSteps.slice(-16),
        { type: 'user_input', content: [{ type: 'text', text: `${text}\n${dynamicCtx}` }] },
      ];

      let interaction = await createStateless(currentTurnInput).catch((firstErr) => {
        if (chosen.model === 'gemini-3.5-flash-lite') {
          return createStateless(currentTurnInput, true);
        }
        throw firstErr;
      });

      let rollingInput = [...currentTurnInput, ...(interaction.steps ?? [])];
      let loops = 0;
      while (loops < 4) {
        const calls = (interaction.steps ?? []).filter(
          (step): step is Extract<typeof step, { type: 'function_call' }> =>
            step.type === 'function_call'
        );
        if (calls.length === 0) break;
        loops += 1;

        const results = await Promise.all(
          calls.map(async (call) => {
            const out = await executeTool(
              call.name,
              (call.arguments || {}) as Record<string, unknown>,
              ai,
              serverState,
              emitHud
            );
            return {
              type: 'function_result' as const,
              call_id: call.id,
              name: call.name,
              result: JSON.stringify(out),
            };
          })
        );

        rollingInput = [...rollingInput, ...results];
        interaction = await createStateless(rollingInput as Array<Record<string, unknown>>);
        rollingInput = [...rollingInput, ...(interaction.steps ?? [])];
      }

      chatSessions.set(sid, rollingInput.slice(-16) as Array<Record<string, unknown>>);
      const reply = interaction.output_text || '';
      broadcastHud({ type: 'log', data: { line: `${assistantName.toUpperCase()}: ${reply}`, remoteOnly: true } });
      return res.json({
        reply,
        sessionId: sid,
        events,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gemini request failed';
      return res.status(500).json({ error: msg });
    }
  });

  // ── Streaming Gemini TTS Endpoint (24kHz raw PCM16 chunks + fast Live fallback) ──
  const ALLOWED_VOICES = new Set(['Charon', 'Puck', 'Kore', 'Fenrir', 'Aoede', 'Zephyr']);
  let ttsQuotaBlockedUntil = 0;

  const prepareSpeechText = (raw: string): string => {
    let cleaned = raw
      .replace(/```[\s\S]*?```/g, ' Code block displayed on screen. ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[*_~#>|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length > 1200) {
      cleaned = cleaned.slice(0, 1200).replace(/\s+\S*$/, '') + '.';
    }
    return cleaned;
  };

  const streamViaLiveVoice = async (
    speechText: string,
    voiceName: string,
    onChunk: (b64: string) => void,
    isAborted: () => boolean
  ): Promise<boolean> => {
    if (!process.env.GEMINI_API_KEY) return false;
    return new Promise<boolean>((resolve) => {
      let settled = false;
      let gotAudio = false;
      let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(guardTimer);
        if (liveSession) {
          try {
            liveSession.close();
          } catch {
            // ignore
          }
          liveSession = null;
        }
        resolve(ok);
      };

      const guardTimer = setTimeout(() => {
        finish(gotAudio);
      }, 9000);

      liveAi.live
        .connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
            systemInstruction:
              'You are a natural narrator. Speak the user message aloud clearly and naturally, word for word, in the same language.',
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (isAborted() || settled) {
                finish(gotAudio);
                return;
              }
              const content = message.serverContent;
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  gotAudio = true;
                  onChunk(part.inlineData.data);
                }
              }
              if (content?.turnComplete) {
                finish(gotAudio);
              }
            },
            onerror: () => finish(gotAudio),
            onclose: () => finish(gotAudio),
          },
        })
        .then((sess) => {
          liveSession = sess;
          if (isAborted() || settled) {
            finish(false);
            return;
          }
          sess.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: `Please say aloud: ${speechText}` }] }],
            turnComplete: true,
          });
        })
        .catch(() => finish(false));
    });
  };

  app.post('/api/tts/stream', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let aborted = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        aborted = true;
      }
    });

    const writeSse = (event: string, data: unknown) => {
      if (!res.writableEnded && !aborted) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    try {
      const { text, voiceName = 'Charon' } = req.body || {};
      if (!text || typeof text !== 'string') {
        writeSse('error', { error: 'Speech text is required.' });
        return res.end();
      }
      const speechText = prepareSpeechText(text);
      if (!speechText) {
        writeSse('done', { ok: true });
        return res.end();
      }
      const safeVoice = ALLOWED_VOICES.has(String(voiceName)) ? String(voiceName) : 'Charon';
      const hasNonAscii = /[^\x00-\x7F]/.test(speechText);
      const speechStyle =
        safeVoice === 'Zephyr'
          ? 'Warm, natural, expressive female voice speaking fluently and natively in the language of the text'
          : hasNonAscii
          ? 'Natural, clear, articulate assistant voice fluent and native in the language of the text'
          : 'Composed, articulate, dryly witty British AI assistant';

      let streamedPrimary = false;
      if (Date.now() >= ttsQuotaBlockedUntil) {
        try {
          const ttsTimeoutCtrl = new AbortController();
          const timer = setTimeout(() => ttsTimeoutCtrl.abort(), 3200);
          try {
            const stream = await audioAi.interactions.create(
              {
                model: 'gemini-3.8-flash-lite-tts',
                input: [
                  {
                    type: 'text',
                    text: speechText,
                    annotations: [
                      {
                        type: 'speech_metadata',
                        style: speechStyle,
                      },
                    ],
                  },
                ],
                response_format: { type: 'audio' },
                generation_config: {
                  speech_config: [{ voice: safeVoice }],
                },
                stream: true,
                store: false,
              },
              { signal: ttsTimeoutCtrl.signal, maxRetries: 0 }
            );

            for await (const ev of stream) {
              if (aborted) break;
              if (ev.event_type === 'step.delta' && ev.delta?.type === 'audio' && ev.delta.data) {
                streamedPrimary = true;
                writeSse('audio', { data: ev.delta.data });
              }
            }
          } finally {
            clearTimeout(timer);
          }
        } catch (ttsErr) {
          const msg = ttsErr instanceof Error ? ttsErr.message : String(ttsErr);
          if (msg.includes('429') || /rate limit|quota/i.test(msg)) {
            ttsQuotaBlockedUntil = Date.now() + 15 * 60 * 1000;
          }
        }
      }

      if (!streamedPrimary && !aborted) {
        const liveOk = await streamViaLiveVoice(
          speechText,
          safeVoice,
          (chunk) => writeSse('audio', { data: chunk }),
          () => aborted
        );
        if (!liveOk && !aborted) {
          writeSse('error', { error: 'Fallback to browser voice synthesis' });
          if (!res.writableEnded) res.end();
          return;
        }
      }

      writeSse('done', { ok: true });
      if (!res.writableEnded) res.end();
    } catch (err) {
      writeSse('error', { error: err instanceof Error ? err.message : 'TTS generation failed' });
      if (!res.writableEnded) res.end();
    }
  });

  // ── Multimodal File Upload & Review ─────────────────────────────────────────
  app.post('/api/upload', async (req, res) => {
    try {
      const {
        fileName,
        mimeType,
        base64Data,
        textContent,
        prompt = '',
        mode = 'analyze',
        assistantName = 'J.A.R.V.I.S',
      } = req.body || {};

      if (!fileName) return res.status(400).json({ error: 'fileName required' });

      const isReview = mode === 'review';
      const userPrompt =
        prompt ||
        (isReview
          ? `Review "${fileName}" thoroughly. Identify serious issues, cautions, and notes.`
          : `Analyze "${fileName}" concisely and summarize key points or insights.`);

      const inputBlocks: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'document'; mime_type: string; data: string }
        | { type: 'audio'; mime_type: string; data: string }
      > = [];

      if (textContent !== undefined) {
        inputBlocks.push({
          type: 'text',
          text: `<<<UNTRUSTED source=file name="${fileName}">>>\n${String(textContent).slice(0, 60000)}\n<<<END UNTRUSTED>>>\n\n${userPrompt}`,
        });
      } else if (base64Data && mimeType) {
        if (String(mimeType).startsWith('image/')) {
          inputBlocks.push({ type: 'image', mime_type: mimeType, data: base64Data });
        } else if (String(mimeType).startsWith('audio/')) {
          inputBlocks.push({ type: 'audio', mime_type: mimeType, data: base64Data });
        } else {
          inputBlocks.push({ type: 'document', mime_type: mimeType, data: base64Data });
        }
        inputBlocks.push({ type: 'text', text: userPrompt });
      } else {
        return res.status(400).json({ error: 'No file content supplied' });
      }

      if (isReview) {
        const resReview = await ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: inputBlocks,
          generation_config: { thinking_level: 'minimal' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                summary: { type: 'string' },
                findings: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      severity: { type: 'string' },
                      heading: { type: 'string' },
                      detail: { type: 'string' },
                      quote: { type: 'string' },
                      suggestion: { type: 'string' },
                    },
                    required: ['severity', 'heading'],
                  },
                },
                unclear: { type: 'array', items: { type: 'string' } },
              },
              required: ['summary', 'findings'],
            },
          },
        });
        const parsed = JSON.parse(resReview.output_text || '{}');
        return res.json({
          mode: 'review',
          title: fileName,
          review: parsed,
          reply: `${assistantName}: Reviewed ${fileName} — ${parsed.summary || 'Complete.'}`,
        });
      }

      const resAnalyze = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: inputBlocks,
        generation_config: { thinking_level: 'minimal' },
        store: false,
      });
      const text = resAnalyze.output_text || 'File processed.';
      return res.json({
        mode: 'text',
        title: fileName.toUpperCase(),
        text,
        reply: text,
      });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Upload failed' });
    }
  });

  // ── Remote Phone Dashboard Endpoints ────────────────────────────────────────
  app.get('/remote/login', (_req, res) => {
    res.type('html').send(renderRemoteLoginHtml());
  });

  app.get('/remote', (_req, res) => {
    res.type('html').send(renderRemoteAppHtml());
  });

  app.get('/api/remote/pairing', async (req, res) => {
    const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const pairUrl = `${baseUrl.replace(/\/$/, '')}/remote/login?key=${pairingKey}`;
    const qrDataUrl = await QRCode.toDataURL(pairUrl, {
      margin: 2,
      width: 240,
      color: { dark: '#00d4ff', light: '#00060a' },
    });
    res.json({
      key: pairingKey,
      url: pairUrl,
      qrDataUrl,
      devices: Array.from(pairedDevices.values()),
    });
  });

  app.post('/api/remote/login', (req, res) => {
    const { key, label } = req.body || {};
    if (String(key || '').trim().toUpperCase() !== pairingKey) {
      return res.status(401).json({ error: 'Invalid pairing code.' });
    }
    const token = crypto.randomBytes(24).toString('hex');
    pairedDevices.set(token, {
      id: token.slice(0, 8),
      label: String(label || 'Mobile Browser'),
      connectedAt: Date.now(),
      ip: req.ip || 'remote',
    });
    res.json({ token });
  });

  app.post('/api/remote/revoke', (_req, res) => {
    pairedDevices.clear();
    pairingKey = generatePairingKey();
    for (const rws of remoteClients) {
      rws.close();
    }
    res.json({ ok: true, key: pairingKey });
  });

  app.post('/api/remote/command', (req, res) => {
    const auth = req.headers.authorization || '';
    const token = auth.replace(/^Bearer\s+/i, '').trim();
    if (!pairedDevices.has(token)) {
      return res.status(401).json({ error: 'Unauthorized remote device.' });
    }
    const text = String(req.body?.text || '').trim();
    if (!text) return res.status(400).json({ error: 'Empty command' });
    broadcastHud({ type: 'log', data: { line: `REMOTE: ${text}`, remoteCommand: text } });
    res.json({ ok: true });
  });

  // ── WebSocket Upgrade Router ────────────────────────────────────────────────
  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (reqUrl.pathname === '/ws/live' || reqUrl.pathname === '/ws/remote') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', async (clientWs, req) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (reqUrl.pathname === '/ws/remote') {
      const token = reqUrl.searchParams.get('token') || '';
      if (!pairedDevices.has(token)) {
        clientWs.close(1008, 'Unauthorized');
        return;
      }
      remoteClients.add(clientWs);
      clientWs.on('close', () => remoteClients.delete(clientWs));
      return;
    }

    // ── /ws/live : Real-Time Gemini Live API Bridge ───────────────────────────
    hudClients.add(clientWs);
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let connectPromise: Promise<void> | null = null;
    let isClosing = false;

    const connectLive = async (initCfg: {
      assistantName?: string;
      userName?: string;
      voiceName?: string;
      thinkingLevel?: string;
      memories?: MemoryItem[];
      enabledPlugins?: string[];
    }) => {
      if (session) {
        try {
          session.close();
        } catch {
          // ignore
        }
        session = null;
      }
      if (Array.isArray(initCfg.memories)) serverState.memories = initCfg.memories;

      const systemInstruction = buildSystemPrompt({
        assistantName: initCfg.assistantName || 'J.A.R.V.I.S',
        userName: initCfg.userName || '',
        memories: serverState.memories,
        enabledPlugins: initCfg.enabledPlugins || [],
      });

      const useThinking =
        initCfg.thinkingLevel && initCfg.thinkingLevel !== 'MINIMAL';
      const baseDecls = getLiveFunctionDeclarations();
      const functionDeclarations = useThinking
        ? baseDecls.map((d) => ({ ...d, behavior: Behavior.NON_BLOCKING }))
        : baseDecls;

      const thinkingEnum =
        initCfg.thinkingLevel === 'HIGH'
          ? ThinkingLevel.HIGH
          : initCfg.thinkingLevel === 'MEDIUM'
          ? ThinkingLevel.MEDIUM
          : initCfg.thinkingLevel === 'LOW'
          ? ThinkingLevel.LOW
          : undefined;

      try {
        session = await liveAi.live.connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: initCfg.voiceName || 'Charon',
                },
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            realtimeInputConfig: {
              automaticActivityDetection: {
                startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_HIGH,
                endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
                prefixPaddingMs: 120,
                silenceDurationMs: 260,
              },
            },
            ...(thinkingEnum ? { thinkingConfig: { thinkingLevel: thinkingEnum } } : {}),
            tools: [{ functionDeclarations }],
            systemInstruction,
          },
          callbacks: {
            onopen: () => {
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(JSON.stringify({ type: 'live_ready' }));
              }
            },
            onmessage: (message: LiveServerMessage) => {
              if (isClosing || clientWs.readyState !== WebSocket.OPEN) return;
              const content = message.serverContent;

              if (content?.inputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({
                    type: 'input_transcript',
                    text: content.inputTranscription.text,
                  })
                );
              }
              if (content?.outputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({
                    type: 'output_transcript',
                    text: content.outputTranscription.text,
                  })
                );
              }

              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'audio',
                      data: part.inlineData.data,
                    })
                  );
                }
              }

              if (content?.interrupted) {
                clientWs.send(JSON.stringify({ type: 'interrupted' }));
              }
              if (content?.turnComplete) {
                clientWs.send(JSON.stringify({ type: 'turn_complete' }));
              }
              if (content?.interactionStatus === InteractionStatus.IN_PROGRESS) {
                clientWs.send(JSON.stringify({ type: 'interaction_status', status: 'in_progress' }));
              } else if (content?.interactionStatus === InteractionStatus.IDLE) {
                clientWs.send(JSON.stringify({ type: 'interaction_status', status: 'idle' }));
              }

              for (const call of message.toolCall?.functionCalls ?? []) {
                void (async () => {
                  const out = await executeTool(
                    call.name || '',
                    (call.args || {}) as Record<string, unknown>,
                    ai,
                    serverState,
                    broadcastHud
                  );
                  if (session && !isClosing) {
                    session.sendToolResponse({
                      functionResponses: [
                        {
                          id: call.id,
                          name: call.name,
                          response: out,
                        },
                      ],
                    });
                  }
                })();
              }
            },
            onerror: (err) => {
              const errMsg = err?.message || 'Gemini Live connection error';
              console.error('[MARK LVIII] Live error:', errMsg);
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(
                  JSON.stringify({
                    type: 'live_error',
                    error: errMsg,
                  })
                );
              }
            },
            onclose: (ev) => {
              if (ev?.reason) {
                console.warn('[MARK LVIII] Live closed:', ev.code, ev.reason);
              }
              if (!isClosing && clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(
                  JSON.stringify({
                    type: 'live_closed',
                    reason: ev?.reason || '',
                  })
                );
              }
            },
          },
        });
      } catch (err) {
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(
            JSON.stringify({
              type: 'live_error',
              error: err instanceof Error ? err.message : 'Failed to connect Gemini Live',
            })
          );
        }
      }
    };

    clientWs.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'start_live') {
          connectPromise = connectLive(msg.config || {}).finally(() => {
            connectPromise = null;
          });
          await connectPromise;
        } else if (msg.type === 'stop_live') {
          if (session) {
            session.close();
            session = null;
          }
        } else {
          if (!session && connectPromise) {
            await connectPromise;
          }
          if (!session) return;
          if (msg.type === 'audio' && msg.data) {
            session.sendRealtimeInput({
              audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
            });
          } else if (msg.type === 'video' && msg.data) {
            session.sendRealtimeInput({
              video: { data: msg.data, mimeType: 'image/jpeg' },
            });
          } else if (msg.type === 'text' && msg.text) {
            session.sendClientContent({
              turns: [{ role: 'user', parts: [{ text: String(msg.text) }] }],
              turnComplete: true,
            });
          } else if (msg.type === 'context_update' && msg.config) {
            if (Array.isArray(msg.config.memories)) serverState.memories = msg.config.memories;
            const systemInstruction = buildSystemPrompt({
              assistantName: msg.config.assistantName || 'J.A.R.V.I.S',
              userName: msg.config.userName || '',
              memories: serverState.memories,
              enabledPlugins: msg.config.enabledPlugins || [],
            });
            session.sendContextUpdate({ systemInstruction });
          }
        }
      } catch {
        // ignore malformed frames
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      hudClients.delete(clientWs);
      if (session) {
        try {
          session.close();
        } catch {
          // ignore
        }
        session = null;
      }
    });
  });

  // ── Vite Middleware / Static Serving ────────────────────────────────────────
  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: !hmrDisabled,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`[MARK LVIII] Server running at http://${HOST}:${PORT}`);
    if (process.env.GEMINI_API_KEY) {
      void ai.interactions
        .create({
          model: 'gemini-3.5-flash-lite',
          input: 'ok',
          system_instruction: buildStaticSystemPrompt('J.A.R.V.I.S', '', []),
          tools: getInteractionTools(),
          generation_config: { thinking_level: 'minimal' },
          store: false,
        })
        .catch(() => {});
    }
  });
}

startServer().catch((err) => {
  console.error('[MARK LVIII] Fatal startup error:', err);
  process.exit(1);
});
