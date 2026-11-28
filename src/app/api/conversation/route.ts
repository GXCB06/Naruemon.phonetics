import {
  CONVERSATION_SCHEMA,
  conversationSystemPrompt,
  parseGenerateRequest,
  parseGeneratedSpec,
  specId,
} from "../../../lib/speaking/generate.ts";
import { aiConfigured, aiJson, sameOrigin } from "../../../lib/ai/aiServer.ts";
import { clientIp, createRateLimiter } from "../../../lib/azure/token.ts";

// Conversation practice: generate a short role-play (prompt, model answer, variants, key phrases) for a topic the
// learner typed. The model's answer is validated before it reaches the app (see speaking/generate.ts); a bad answer is
// a 502 so the client can fall back to the curated scenarios in speaking/scenarios.ts.
//
// GET tells the page whether generation is on. It is off without ANTHROPIC_API_KEY or GEMINI_API_KEY; the curated
// scenarios keep the feature usable either way.

const NO_STORE = { "Cache-Control": "no-store" };
const limiter = createRateLimiter({ limit: 8, windowMs: 60_000 });

function json(body: unknown, status: number, extra: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { ...NO_STORE, ...extra } });
}

export function GET() {
  return json({ enabled: aiConfigured() }, 200);
}

export async function POST(request: Request) {
  if (!aiConfigured()) return json({ error: "ai_not_configured" }, 501);
  if (!sameOrigin(request)) return json({ error: "forbidden" }, 403);
  const hit = limiter.hit(clientIp(request.headers), Date.now());
  if (!hit.ok) return json({ error: "rate_limited" }, 429, { "Retry-After": String(hit.retryAfterSec) });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_json" }, 400);
  }
  const parsed = parseGenerateRequest(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  const system = conversationSystemPrompt(parsed.value);
  const r = await aiJson({
    system,
    turns: [{ role: "user", content: `Write the conversation about: ${parsed.value.topic}` }],
    schema: CONVERSATION_SCHEMA as unknown as Record<string, unknown>,
    effort: "low",
    maxTokens: 3000,
    tier: "quality",
  });
  if (!r.ok) return json({ error: r.reason }, r.reason === "rate_limited" ? 429 : r.reason === "refused" ? 422 : 502);

  const spec = parseGeneratedSpec(r.text, specId(parsed.value.topic));
  if (!spec) return json({ error: "bad_spec" }, 502);
  return json({ spec }, 200);
}
