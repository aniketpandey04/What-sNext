// Supabase Edge Function: weekly-coach
// Deploy with:
//   supabase functions deploy weekly-coach
// Set either secret (never put API keys in the mobile/web app!):
//   supabase secrets set GEMINI_API_KEY=...   (optional, checked first)
//   supabase secrets set OPENAI_API_KEY=...   (optional fallback)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface CoachPayload {
  period: 'daily' | 'weekly' | 'monthly';
  tasksDone: number;
  tasksScheduled: number;
  completionRate: number;
  fallbackWins: number;
  timeSpentMin: number;
  currentStreak: number;
  bestDayLabel?: string | null;
  worstDayLabel?: string | null;
  topSuggestions?: string[];
}

interface CoachResponse {
  summary: string;
  encouragement: string;
  nextTinyStep: string;
  source: 'ai' | 'fallback';
}

function buildFallback(p: CoachPayload): CoachResponse {
  const rate = p.completionRate;
  const summary = `Over your ${p.period} check-in, you completed ${p.tasksDone}/${p.tasksScheduled} tasks (${rate}%) across ${p.timeSpentMin} min, with a ${p.currentStreak}-day streak.`;
  const encouragement =
    p.fallbackWins > 0
      ? `Your ${p.fallbackWins} minimum-viable win${p.fallbackWins > 1 ? 's' : ''} kept the habit alive on tougher days — that is real consistency.`
      : rate >= 80
      ? 'Strong, calm rhythm. Protect your rest so this pace stays effortless.'
      : 'Every check-in counts. Consistency comes from returning gently, not perfection.';
  const nextTinyStep =
    p.topSuggestions?.[0] ??
    'Pick one 10-minute high-leverage task for tomorrow morning and give it a 2-minute fallback.';
  return { summary, encouragement, nextTinyStep, source: 'fallback' };
}

function buildPrompt(p: CoachPayload): string {
  return [
    'You are the calm, kind, concise coach inside the "What\'sNext" consistency app.',
    'Respond ONLY with valid JSON containing keys: "summary", "encouragement", "nextTinyStep".',
    'Keep each field 1–2 short sentences. No guilt, no hype, practical and steady.',
    `Stats: period=${p.period}, done=${p.tasksDone}/${p.tasksScheduled} (${p.completionRate}%), minWins=${p.fallbackWins}, timeSpent=${p.timeSpentMin}m, streak=${p.currentStreak}d, bestDay=${p.bestDayLabel ?? 'n/a'}, lightestDay=${p.worstDayLabel ?? 'n/a'}.`,
    p.topSuggestions?.length ? `Observed patterns: ${p.topSuggestions.join(' | ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function safeParseJson(text: string): Partial<CoachResponse> | null {
  try {
    const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned) as Partial<CoachResponse>;
    if (parsed.summary && parsed.encouragement && parsed.nextTinyStep) return parsed;
    return null;
  } catch {
    return null;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Verify authenticated Supabase user
    const authHeader = req.headers.get('Authorization');
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnon = Deno.env.get('SUPABASE_ANON_KEY');
    if (supabaseUrl && supabaseAnon && authHeader) {
      const client = createClient(supabaseUrl, supabaseAnon, {
        global: { headers: { Authorization: authHeader } },
      });
      const { error: userErr } = await client.auth.getUser();
      if (userErr) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    } else if (supabaseUrl && supabaseAnon) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const payload = (await req.json()) as CoachPayload;
    const prompt = buildPrompt(payload);

    // 1. Try Gemini if configured
    const geminiKey = Deno.env.get('GEMINI_API_KEY');
    if (geminiKey) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        const parsed = safeParseJson(raw);
        if (parsed) {
          return new Response(
            JSON.stringify({
              summary: parsed.summary,
              encouragement: parsed.encouragement,
              nextTinyStep: parsed.nextTinyStep,
              source: 'ai',
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }
    }

    // 2. Try OpenAI if configured
    const openaiKey = Deno.env.get('OPENAI_API_KEY');
    if (openaiKey) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const raw = data.choices?.[0]?.message?.content ?? '';
        const parsed = safeParseJson(raw);
        if (parsed) {
          return new Response(
            JSON.stringify({
              summary: parsed.summary,
              encouragement: parsed.encouragement,
              nextTinyStep: parsed.nextTinyStep,
              source: 'ai',
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }
    }

    // 3. Calm rule-based fallback if no AI key secret is set yet
    return new Response(JSON.stringify(buildFallback(payload)), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
