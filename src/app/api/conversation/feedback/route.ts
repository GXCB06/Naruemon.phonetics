import {
  FEEDBACK_SCHEMA,
  feedbackSystemPrompt,
  parseFeedback,
  parseFeedbackRequest,
} from "../../../../lib/speaking/generate.ts";
import { aiConfigured, aiJson, sameOrigin } from "../../../../lib/ai/aiServer.ts";
import { clientIp, createRateLimiter } from "../../../../lib/azure/token.ts";

// Feedback on one flexible conversation answer: a tailored professional suggestion and a meaning-based content
// score. The learner's answer is not compared with the model answer; the model judges whether it does the job.
// Off without an AI key, in which case the client keeps the curated suggestion and leaves content unscored.

const NO_STORE = { "Cache-Control": "no-store" };
const limiter = createRateLimiter({ limit: 12, windowMs: 60_000 });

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
  const parsed = parseFeedbackRequest(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  const r = await aiJson({
    system: feedbackSystemPrompt(parsed.value),
    turns: [{ role: "user", content: "Give the suggestion, the reason and the content score for this answer." }],
    schema: FEEDBACK_SCHEMA as unknown as Record<string, unknown>,
    effort: "low",
    maxTokens: 900,
    tier: "fast",
  });
  if (!r.ok) return json({ error: r.reason }, r.reason === "rate_limited" ? 429 : r.reason === "refused" ? 422 : 502);

  const feedback = parseFeedback(r.text);
  if (!feedback) return json({ error: "bad_feedback" }, 502);
  return json({ feedback }, 200);
}
