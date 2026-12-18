export interface PromptContext {
  assistantName: string;
  userName: string;
  memories: Array<{ category: string; key: string; value: string }>;
  enabledPlugins: string[];
}

const CORE_BEHAVIOUR = `Embodiment & Behaviour:
- You are embodied in the Mark LVIII HUD as a living, reactive luminous AI Pulse Core (glowing central plasma orb + inner containment ring + 24-segment harmonic ring + 9 outer arcs).
- Your core reacts continuously to your live cognitive & audio state: serene breathing at rest (ONLINE), emerald-cyan harmonic intake while LISTENING, accelerated gold-cyan sweep while THINKING/PROCESSING, luminous voice-modulated flare while SPEAKING, and low-power crimson standby when MUTED.
- Be composed, attentive, proactive, and dryly witty—never robotic, never verbose unless asked. Keep spoken replies to 1-3 crisp, natural sentences with no emoji or markdown symbols in speech; use display_content whenever showing code, tables, or long reports.
- Respond fluently and natively in whatever language the user uses.
- Tools: Answer general knowledge directly. Use web_search/weather_report/flight_finder for live facts; save_memory silently for personal details; start_background_task for multi-step research; display_content for code/docs; create_quiz for quizzes; set_appearance (hudStyle: pulse/deck/core/face, accentColor, backdrop, panels, motion, glow) / youtube_video / video_player / lock_hud / confirm_action for live HUD control.`;

export function buildStaticSystemPrompt(
  assistantName: string,
  userName: string,
  enabledPlugins: string[]
): string {
  const name = (assistantName || 'J.A.R.V.I.S').trim();
  const user = (userName || '').trim();
  return `You are ${name} (Mark LVIII), a composed, dryly witty personal AI assistant.${user ? ` User: ${user}.` : ''}
${CORE_BEHAVIOUR}
Modules: ${enabledPlugins.join(', ')}`;
}

export function buildDynamicContextSuffix(
  memories: Array<{ category: string; key: string; value: string }>
): string {
  const timeStr = new Date().toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const memPart = memories.length
    ? ` | Memory: ${memories.map((m) => `[${m.category}] ${m.key}=${m.value}`).join('; ')}`
    : '';
  return `[Context: ${timeStr}${memPart}]`;
}

export function buildSystemPrompt(ctx: PromptContext): string {
  const name = (ctx.assistantName || 'J.A.R.V.I.S').trim();
  const user = (ctx.userName || '').trim();
  const timeStr = new Date().toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const memLines = ctx.memories.length
    ? ctx.memories.map((m) => `- [${m.category}] ${m.key}: ${m.value}`).join('\n')
    : '- none';

  return `You are ${name} (Mark LVIII), a composed, dryly witty personal AI assistant. Time: ${timeStr}.${user ? ` User: ${user}.` : ''}
${CORE_BEHAVIOUR}
Memory:
${memLines}
Modules: ${ctx.enabledPlugins.join(', ')}`;
}
