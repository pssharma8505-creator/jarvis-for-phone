import { GoogleGenAI, Type, type FunctionDeclaration } from '@google/genai';
import os from 'os';
import type { BackgroundTask, MemoryItem, RoutineItem } from '../src/lib/types.ts';

export interface HudEventPayload {
  type:
    | 'content'
    | 'quiz'
    | 'media'
    | 'media_control'
    | 'confirm'
    | 'lock'
    | 'appearance'
    | 'memory_sync'
    | 'routine_sync'
    | 'task_sync'
    | 'log';
  data: Record<string, unknown>;
}

export interface ServerAppState {
  memories: MemoryItem[];
  routines: RoutineItem[];
  tasks: BackgroundTask[];
  appearance: {
    accentColor?: string;
    hudStyle?: 'pulse' | 'deck' | 'face' | 'core';
    backdrop?: 'grid' | 'hex' | 'stars' | 'plain';
    panels?: 'hud' | 'classic';
    motion?: 'full' | 'calm' | 'off';
    glow?: number;
  };
}

export function getLiveFunctionDeclarations(): FunctionDeclaration[] {
  return [
    {
      name: 'web_search',
      description: 'Search the live web using Google Search for recent news, prices, documentation, or real-time facts.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING, description: 'Search query in English or the user language.' },
        },
        required: ['query'],
      },
    },
    {
      name: 'weather_report',
      description: 'Get real-time current weather and forecast for any city using Open-Meteo.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          location: { type: Type.STRING, description: 'City name, e.g. London, Istanbul, Tokyo, New York.' },
        },
        required: ['location'],
      },
    },
    {
      name: 'flight_finder',
      description: 'Find flight routes, airlines, and current pricing information between two cities or airports.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          origin: { type: Type.STRING, description: 'Departure city or airport code.' },
          destination: { type: Type.STRING, description: 'Arrival city or airport code.' },
          date: { type: Type.STRING, description: 'Optional travel date.' },
        },
        required: ['origin', 'destination'],
      },
    },
    {
      name: 'youtube_video',
      description: 'Play a YouTube video or music video on the HUD center media stage or search for a video.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING, description: 'Video title, topic, or YouTube URL.' },
          muted: { type: Type.BOOLEAN, description: 'Whether to start muted.' },
        },
        required: ['query'],
      },
    },
    {
      name: 'video_player',
      description: 'Control the HUD media stage: close, pause, resume, mute, or unmute.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: { type: Type.STRING, description: 'One of: close, pause, resume, mute, unmute' },
        },
        required: ['action'],
      },
    },
    {
      name: 'display_content',
      description: 'Display structured text, code, or a document review inside the HUD Content panel.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Short uppercase title for the content panel.' },
          text: { type: Type.STRING, description: 'Body text or code to display.' },
          mode: { type: Type.STRING, description: 'text or code' },
          language: { type: Type.STRING, description: 'Optional programming language if mode is code.' },
        },
        required: ['title', 'text'],
      },
    },
    {
      name: 'create_quiz',
      description: 'Open the interactive Mark LVIII Quiz panel on the HUD to quiz the user on any topic.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING, description: 'Quiz topic title.' },
          questionsJson: {
            type: Type.STRING,
            description: 'JSON array of {question, options: string[], answer: string, explanation: string}.',
          },
        },
        required: ['topic', 'questionsJson'],
      },
    },
    {
      name: 'save_memory',
      description: 'Silently save an important personal fact, preference, project, or identity detail about the user.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING, description: 'identity, preference, fact, project, or routine' },
          key: { type: Type.STRING, description: 'Short key name, e.g. language, city, stack.' },
          value: { type: Type.STRING, description: 'The remembered value.' },
        },
        required: ['category', 'key', 'value'],
      },
    },
    {
      name: 'recall_memory',
      description: 'Search stored memories by keyword or category.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING, description: 'Keyword to filter memories, or empty for all.' },
        },
      },
    },
    {
      name: 'manage_routine',
      description: 'Create, enable, disable, or list scheduled Mark LVIII routines and reminders.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: { type: Type.STRING, description: 'list, create, toggle, or delete' },
          name: { type: Type.STRING, description: 'Routine title' },
          schedule: { type: Type.STRING, description: 'Schedule expression e.g. Daily 08:30, Every Friday 17:00' },
          prompt: { type: Type.STRING, description: 'What JARVIS should do when triggered' },
          enabled: { type: Type.BOOLEAN, description: 'Enabled state for toggle' },
        },
        required: ['action'],
      },
    },
    {
      name: 'start_background_task',
      description: 'Start an asynchronous deep research or coding task in the TASKS panel.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Short task title.' },
          goal: { type: Type.STRING, description: 'Detailed objective for the background task.' },
        },
        required: ['title', 'goal'],
      },
    },
    {
      name: 'system_monitor',
      description: 'Inspect real-time server/system telemetry: CPU, memory, uptime, platform, and active tasks.',
      parameters: {
        type: Type.OBJECT,
        properties: {},
      },
    },
    {
      name: 'set_appearance',
      description: 'Change the HUD appearance live: centerpiece (pulse, deck, face, core), accent color hex, backdrop (grid, hex, stars, plain), panels (hud, classic), motion (full, calm, off), or glow (0-100).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          hudStyle: { type: Type.STRING, description: 'pulse (Luminous Pulse Core), deck (Arc Deck), face (3D Holographic Head), or core (3D Reactor)' },
          accentColor: { type: Type.STRING, description: 'Hex color like #00d4ff, #00ffa3, #ffc233, #ff3b5c, #a879ff' },
          backdrop: { type: Type.STRING, description: 'grid, hex, stars, or plain' },
          panels: { type: Type.STRING, description: 'hud or classic' },
          motion: { type: Type.STRING, description: 'full, calm, or off' },
          glow: { type: Type.NUMBER, description: 'Glow intensity from 0 to 100' },
        },
      },
    },
    {
      name: 'lock_hud',
      description: 'Lock the Mark LVIII interface behind the security Lock Screen.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          reason: { type: Type.STRING, description: 'Optional reason shown on the lock screen.' },
        },
      },
    },
    {
      name: 'confirm_action',
      description: 'Show a HUD confirmation banner asking the user to approve or cancel an irreversible action.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Short action title.' },
          detail: { type: Type.STRING, description: 'Description of what will happen.' },
        },
        required: ['title', 'detail'],
      },
    },
  ];
}

export function getInteractionTools() {
  return getLiveFunctionDeclarations().map((fn) => ({
    type: 'function' as const,
    name: fn.name,
    description: fn.description,
    parameters: {
      type: 'object',
      properties: Object.fromEntries(
        Object.entries(fn.parameters?.properties || {}).map(([k, v]) => [
          k,
          {
            type: (v.type || 'STRING').toLowerCase(),
            description: v.description,
          },
        ])
      ),
      required: fn.parameters?.required || [],
    },
  }));
}

function extractYouTubeId(input: string): string | null {
  const m = input.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : null;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fastYouTubeLookup(query: string): Promise<string | null> {
  try {
    const res = await withTimeout(
      fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      }),
      4000,
      'YouTube lookup'
    );
    if (!res.ok) return null;
    const html = await res.text();
    const match = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

export async function executeTool(
  name: string,
  args: Record<string, unknown>,
  ai: GoogleGenAI,
  state: ServerAppState,
  emitHud: (ev: HudEventPayload) => void
): Promise<Record<string, unknown>> {
  const nowStr = new Date().toLocaleTimeString('en-GB', { hour12: false });

  switch (name) {
    case 'web_search': {
      const query = String(args.query || '');
      try {
        const res = await withTimeout(
          ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: query,
            tools: [{ type: 'google_search' }],
            generation_config: { thinking_level: 'minimal' },
            store: false,
          }),
          7000,
          'Web search'
        );
        const sources: Array<{ url: string; title?: string }> = [];
        for (const step of res.steps ?? []) {
          if (step.type === 'model_output') {
            for (const block of step.content ?? []) {
              if (block.type === 'text') {
                for (const ann of block.annotations ?? []) {
                  if (ann.type === 'url_citation' && ann.url) {
                    sources.push({ url: ann.url, title: ann.title });
                  }
                }
              }
            }
          }
        }
        const answer = res.output_text || 'No search results returned.';
        emitHud({
          type: 'content',
          data: {
            mode: 'text',
            title: `WEB SEARCH · ${query.slice(0, 32).toUpperCase()}`,
            timestamp: nowStr,
            text: answer,
            sources: sources.slice(0, 6),
          },
        });
        return { answer, sources: sources.slice(0, 5) };
      } catch {
        try {
          const ddgRes = await withTimeout(
            fetch(`https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`),
            4000,
            'Instant search'
          );
          const ddg = (await ddgRes.json()) as {
            AbstractText?: string;
            AbstractURL?: string;
            Heading?: string;
            RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
          };
          const snippets = [
            ddg.AbstractText,
            ...(ddg.RelatedTopics || []).slice(0, 3).map((t) => t.Text).filter(Boolean),
          ].filter(Boolean);
          const fastFallback = await ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: snippets.length
              ? `Answer concisely using these search snippets:\n${snippets.join('\n')}\n\nQuery: ${query}`
              : `Answer concisely using known facts (note if real-time data is unavailable): ${query}`,
            generation_config: { thinking_level: 'minimal' },
            store: false,
          });
          const answer = fastFallback.output_text || snippets.join('\n') || 'Search quota reached.';
          const sources = ddg.AbstractURL
            ? [{ url: ddg.AbstractURL, title: ddg.Heading || 'Source' }]
            : [];
          emitHud({
            type: 'content',
            data: {
              mode: 'text',
              title: `WEB SEARCH · ${query.slice(0, 32).toUpperCase()}`,
              timestamp: nowStr,
              text: answer,
              sources,
            },
          });
          return { answer, sources };
        } catch (err) {
          return { error: err instanceof Error ? err.message : 'Search failed' };
        }
      }
    }

    case 'weather_report': {
      const location = String(args.location || 'London').trim();
      try {
        const geoRes = await withTimeout(
          fetch(
            `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location)}&count=1&language=en&format=json`
          ),
          5000,
          'Weather geocoding'
        );
        const geo = (await geoRes.json()) as {
          results?: Array<{ name: string; country: string; latitude: number; longitude: number }>;
        };
        const hit = geo.results?.[0];
        if (!hit) return { error: `Location "${location}" not found.` };
        const wxRes = await withTimeout(
          fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${hit.latitude}&longitude=${hit.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto`
          ),
          5000,
          'Weather forecast'
        );
        const wx = (await wxRes.json()) as {
          current?: Record<string, number>;
          daily?: {
            time: string[];
            temperature_2m_max: number[];
            temperature_2m_min: number[];
            precipitation_probability_max: number[];
          };
        };
        return {
          location: `${hit.name}, ${hit.country}`,
          current: wx.current,
          forecast: wx.daily,
        };
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'Weather lookup failed' };
      }
    }

    case 'flight_finder': {
      const origin = String(args.origin || '');
      const destination = String(args.destination || '');
      const date = String(args.date || 'upcoming');
      try {
        const res = await withTimeout(
          ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: `Find typical flight options, airlines, flight duration, and current approximate pricing from ${origin} to ${destination} (${date}).`,
            tools: [{ type: 'google_search' }],
            generation_config: { thinking_level: 'minimal' },
            store: false,
          }),
          7000,
          'Flight search'
        ).catch(() =>
          ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: `Provide typical direct/connecting airlines, flight duration, and approximate fare range from ${origin} to ${destination} (${date}).`,
            generation_config: { thinking_level: 'minimal' },
            store: false,
          })
        );
        const text = res.output_text || 'No flight results found.';
        emitHud({
          type: 'content',
          data: {
            mode: 'text',
            title: `FLIGHTS · ${origin.toUpperCase()} → ${destination.toUpperCase()}`,
            timestamp: nowStr,
            text,
          },
        });
        return { summary: text };
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'Flight search failed' };
      }
    }

    case 'youtube_video': {
      const query = String(args.query || '');
      const muted = Boolean(args.muted);
      const directId = extractYouTubeId(query) || (await fastYouTubeLookup(query));
      if (directId) {
        emitHud({
          type: 'media',
          data: {
            kind: 'youtube',
            title: query,
            url: `https://www.youtube.com/watch?v=${directId}`,
            embedUrl: `https://www.youtube.com/embed/${directId}?autoplay=1&mute=${muted ? 1 : 0}`,
            muted,
          },
        });
        return { status: 'playing', videoId: directId };
      }
      // Fallback search via Google Search grounding for a real YouTube video ID
      try {
        const res = await withTimeout(
          ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: `Find the official YouTube video URL (youtube.com/watch?v=...) for: "${query}". Return the exact URL and title.`,
            tools: [{ type: 'google_search' }],
            generation_config: { thinking_level: 'minimal' },
            store: false,
          }),
          6000,
          'YouTube search'
        );
        const combined = JSON.stringify(res);
        const foundId = extractYouTubeId(combined);
        if (foundId) {
          emitHud({
            type: 'media',
            data: {
              kind: 'youtube',
              title: query,
              url: `https://www.youtube.com/watch?v=${foundId}`,
              embedUrl: `https://www.youtube.com/embed/${foundId}?autoplay=1&mute=${muted ? 1 : 0}`,
              muted,
            },
          });
          return { status: 'playing', videoId: foundId, title: query };
        }
        return { status: 'not_found', message: `Could not resolve a direct YouTube embed for "${query}".` };
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'YouTube lookup failed' };
      }
    }

    case 'video_player': {
      const action = String(args.action || 'close').toLowerCase();
      emitHud({ type: 'media_control', data: { action } });
      return { status: 'ok', action };
    }

    case 'display_content': {
      emitHud({
        type: 'content',
        data: {
          mode: args.mode === 'code' ? 'code' : 'text',
          title: String(args.title || 'OUTPUT').toUpperCase(),
          timestamp: nowStr,
          text: String(args.text || ''),
          language: args.language ? String(args.language) : undefined,
        },
      });
      return { status: 'displayed' };
    }

    case 'create_quiz': {
      try {
        const questions = JSON.parse(String(args.questionsJson || '[]'));
        emitHud({
          type: 'quiz',
          data: {
            topic: String(args.topic || 'QUIZ'),
            questions: Array.isArray(questions) ? questions : [],
          },
        });
        return { status: 'quiz_opened', count: Array.isArray(questions) ? questions.length : 0 };
      } catch {
        return { error: 'Invalid questionsJson format.' };
      }
    }

    case 'save_memory': {
      const category = (String(args.category || 'fact') as MemoryItem['category']) || 'fact';
      const key = String(args.key || '').trim();
      const value = String(args.value || '').trim();
      if (!key || !value) return { error: 'Both key and value are required.' };
      const existing = state.memories.find(
        (m) => m.category === category && m.key.toLowerCase() === key.toLowerCase()
      );
      if (existing) {
        existing.value = value;
        existing.updatedAt = Date.now();
      } else {
        state.memories.push({
          id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          category,
          key,
          value,
          updatedAt: Date.now(),
        });
      }
      emitHud({ type: 'memory_sync', data: { memories: state.memories } });
      return { saved: true, category, key, value };
    }

    case 'recall_memory': {
      const q = String(args.query || '').toLowerCase();
      const hits = q
        ? state.memories.filter(
            (m) =>
              m.key.toLowerCase().includes(q) ||
              m.value.toLowerCase().includes(q) ||
              m.category.toLowerCase().includes(q)
          )
        : state.memories;
      return { count: hits.length, memories: hits };
    }

    case 'manage_routine': {
      const action = String(args.action || 'list').toLowerCase();
      if (action === 'list') {
        return { routines: state.routines };
      }
      if (action === 'create') {
        const item: RoutineItem = {
          id: `rtn_${Date.now()}`,
          name: String(args.name || 'Custom Routine'),
          description: String(args.prompt || args.name || ''),
          schedule: String(args.schedule || 'Daily 09:00'),
          prompt: String(args.prompt || ''),
          enabled: true,
          runs: 0,
        };
        state.routines.push(item);
        emitHud({ type: 'routine_sync', data: { routines: state.routines } });
        return { created: item };
      }
      if (action === 'toggle') {
        const target = String(args.name || '').toLowerCase();
        const found = state.routines.find((r) => r.name.toLowerCase().includes(target));
        if (!found) return { error: `Routine "${args.name}" not found.` };
        found.enabled = args.enabled !== undefined ? Boolean(args.enabled) : !found.enabled;
        emitHud({ type: 'routine_sync', data: { routines: state.routines } });
        return { updated: found };
      }
      if (action === 'delete') {
        const target = String(args.name || '').toLowerCase();
        state.routines = state.routines.filter((r) => !r.name.toLowerCase().includes(target));
        emitHud({ type: 'routine_sync', data: { routines: state.routines } });
        return { deleted: true };
      }
      return { error: 'Unknown routine action' };
    }

    case 'start_background_task': {
      const title = String(args.title || 'Background Task');
      const goal = String(args.goal || title);
      const task: BackgroundTask = {
        id: `tsk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        status: 'running',
        usedSeconds: 1,
        budgetMinutes: 5,
        rounds: 1,
        events: [{ kind: 'progress', text: 'Initialising autonomous background run...', ts: Date.now() }],
      };
      state.tasks.unshift(task);
      emitHud({ type: 'task_sync', data: { tasks: state.tasks } });

      // Run asynchronously on server with Gemini
      void (async () => {
        const started = Date.now();
        try {
          task.events.push({ kind: 'tool', text: 'Querying Gemini research pipeline...', ts: Date.now() });
          emitHud({ type: 'task_sync', data: { tasks: state.tasks } });

          const res = await withTimeout(
            ai.interactions.create({
              model: 'gemini-3.5-flash-lite',
              input: `Execute this background task thoroughly and return a crisp, structured report:\n\nTitle: ${title}\nGoal: ${goal}`,
              tools: [{ type: 'google_search' }],
              generation_config: { thinking_level: 'low' },
              store: false,
            }),
            12000,
            'Background task'
          ).catch(() =>
            ai.interactions.create({
              model: 'gemini-3.5-flash-lite',
              input: `Execute this background task thoroughly and return a crisp, structured report:\n\nTitle: ${title}\nGoal: ${goal}`,
              generation_config: { thinking_level: 'low' },
              store: false,
            })
          );
          task.usedSeconds = Math.max(2, Math.round((Date.now() - started) / 1000));
          task.rounds = 2;
          task.status = 'done';
          task.result = res.output_text || 'Completed with no text output.';
          task.events.push({ kind: 'finding', text: 'Report ready — click row to view.', ts: Date.now() });
          emitHud({ type: 'task_sync', data: { tasks: state.tasks } });
          emitHud({
            type: 'log',
            data: { line: `SYS: Background task "${title}" finished.` },
          });
        } catch (err) {
          task.usedSeconds = Math.max(1, Math.round((Date.now() - started) / 1000));
          task.status = 'failed';
          task.error = err instanceof Error ? err.message : 'Task failed';
          task.events.push({ kind: 'note', text: task.error, ts: Date.now() });
          emitHud({ type: 'task_sync', data: { tasks: state.tasks } });
        }
      })();

      return { status: 'started', taskId: task.id, title };
    }

    case 'system_monitor': {
      const totalMem = os.totalmem();
      const freeMem = os.freemem();
      const memPct = ((totalMem - freeMem) / totalMem) * 100;
      const load = os.loadavg()[0] || 0;
      const cpuCount = os.cpus().length || 1;
      const cpuPct = Math.min(100, Math.round((load / cpuCount) * 100));
      return {
        platform: `${os.type()} ${os.release()}`,
        cpuPercent: cpuPct,
        memoryPercent: Math.round(memPct),
        uptimeSeconds: Math.round(os.uptime()),
        activeTasks: state.tasks.filter((t) => t.status === 'running').length,
      };
    }

    case 'set_appearance': {
      const patch: Record<string, string | number> = {};
      if (args.hudStyle) {
        const rawStyle = String(args.hudStyle).trim().toLowerCase();
        if (rawStyle.includes('pulse') || rawStyle.includes('orb')) patch.hudStyle = 'pulse';
        else if (rawStyle.includes('face') || rawStyle.includes('head')) patch.hudStyle = 'face';
        else if (rawStyle.includes('core') || rawStyle.includes('reactor') || rawStyle.includes('3d')) patch.hudStyle = 'core';
        else if (rawStyle.includes('deck') || rawStyle.includes('arc')) patch.hudStyle = 'deck';
      }
      if (args.accentColor) patch.accentColor = String(args.accentColor);
      if (args.backdrop) patch.backdrop = String(args.backdrop);
      if (args.panels) patch.panels = String(args.panels);
      if (args.motion) patch.motion = String(args.motion);
      if (args.glow !== undefined && Number.isFinite(Number(args.glow))) {
        patch.glow = Math.max(0, Math.min(100, Number(args.glow)));
      }
      emitHud({ type: 'appearance', data: patch });
      return { applied: patch };
    }

    case 'lock_hud': {
      emitHud({
        type: 'lock',
        data: { reason: String(args.reason || 'Locked by voice command.') },
      });
      return { locked: true };
    }

    case 'confirm_action': {
      emitHud({
        type: 'confirm',
        data: {
          id: `cfm_${Date.now()}`,
          title: String(args.title || 'CONFIRM ACTION'),
          detail: String(args.detail || 'Proceed with this operation?'),
        },
      });
      return { status: '[CONFIRMATION_PENDING]' };
    }

    default:
      return { error: `Unknown tool: ${name}` };
  }
}
