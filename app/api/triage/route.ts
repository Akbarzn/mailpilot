import { NextRequest, NextResponse } from "next/server";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "openai/gpt-oss-20b";

const CATEGORIES = ["sales", "support", "billing", "partnership", "spam", "other"] as const;
const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
const SENTIMENTS = ["positive", "neutral", "negative"] as const;

export type Category = (typeof CATEGORIES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Sentiment = (typeof SENTIMENTS)[number];

export interface ActionItem {
  task: string;
  deadline: string | null;
}

export interface TriageResult {
  category: Category;
  priority: Priority;
  sentiment: Sentiment;
  summary: string;
  actionItems: ActionItem[];
  draftReplies: {
    formal: string;
    friendly: string;
    concise: string;
  };
}

const SYSTEM_PROMPT = `You are an email triage assistant for a small software company. ` +
  `Classify the email and draft replies. ` +
  `Respond with STRICT JSON ONLY — no markdown fences, no explanation, no extra text. ` +
  `The JSON object must have exactly these fields:\n` +
  `- "category": one of "sales", "support", "billing", "partnership", "spam", "other"\n` +
  `- "priority": one of "low", "medium", "high", "urgent" ` +
  `(urgent = time-sensitive deadline, outage, or angry customer at risk of churning; ` +
  `high = blocking a launch or a paying customer; medium = normal request; low = FYI or no deadline)\n` +
  `- "sentiment": one of "positive", "neutral", "negative"\n` +
  `- "summary": 1-2 sentences summarizing what the sender wants\n` +
  `- "actionItems": array of objects {"task": string, "deadline": string or null} ` +
  `(concrete follow-ups with deadlines when the email mentions one, otherwise null; empty array if none)\n` +
  `- "draftReplies": object with exactly three fields "formal", "friendly", "concise", ` +
  `each a complete ready-to-send reply in the same language as the email. ` +
  `The formal reply is polite and professional, the friendly reply is warm and conversational, ` +
  `the concise reply is at most 3 short sentences. Address the sender by name when it is known.`;

function stripFences(text: string): string {
  let t = text.trim();
  // Remove ```json ... ``` or ``` ... ``` wrappers if the model added them.
  if (t.startsWith("```")) {
    t = t.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
  }
  return t.trim();
}

function sanitize(parsed: unknown): TriageResult | null {
  if (typeof parsed !== "object" || parsed === null) return null;
  const p = parsed as Record<string, unknown>;
  const category = CATEGORIES.includes(p.category as Category)
    ? (p.category as Category)
    : "other";
  const priority = PRIORITIES.includes(p.priority as Priority)
    ? (p.priority as Priority)
    : "medium";
  const sentiment = SENTIMENTS.includes(p.sentiment as Sentiment)
    ? (p.sentiment as Sentiment)
    : "neutral";
  const summary =
    typeof p.summary === "string" && p.summary.trim()
      ? p.summary.trim()
      : "No summary provided.";
  const actionItems: ActionItem[] = Array.isArray(p.actionItems)
    ? p.actionItems
        .filter(
          (a): a is Record<string, unknown> =>
            typeof a === "object" && a !== null && typeof a.task === "string",
        )
        .map((a) => ({
          task: (a.task as string).trim(),
          deadline:
            typeof a.deadline === "string" && (a.deadline as string).trim()
              ? (a.deadline as string).trim()
              : null,
        }))
    : [];
  const drafts =
    typeof p.draftReplies === "object" && p.draftReplies !== null
      ? (p.draftReplies as Record<string, unknown>)
      : {};
  const draftReplies = {
    formal:
      typeof drafts.formal === "string" && drafts.formal.trim()
        ? drafts.formal.trim()
        : "",
    friendly:
      typeof drafts.friendly === "string" && drafts.friendly.trim()
        ? drafts.friendly.trim()
        : "",
    concise:
      typeof drafts.concise === "string" && drafts.concise.trim()
        ? drafts.concise.trim()
        : "",
  };
  if (!draftReplies.formal && !draftReplies.friendly && !draftReplies.concise) {
    return null;
  }
  return { category, priority, sentiment, summary, actionItems, draftReplies };
}

export async function POST(req: NextRequest) {
  let body: { email?: string; apiKey?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
  }
  const { email, apiKey } = body;
  const key = (apiKey || "").trim() || process.env.GROQ_API_KEY || "";
  if (!key) {
    return NextResponse.json(
      {
        error: "MISSING_API_KEY",
        message:
          "No Groq API key found. Add GROQ_API_KEY as an environment variable, or paste a key in the app settings.",
      },
      { status: 400 },
    );
  }
  if (!email?.trim()) {
    return NextResponse.json({ error: "EMPTY_EMAIL" }, { status: 400 });
  }

  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `Email to triage:\n\n${email}` },
      ],
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    return NextResponse.json(
      {
        error: "GROQ_ERROR",
        message: err?.error?.message || `Groq API error: ${res.status}`,
      },
      { status: res.status },
    );
  }
  const data = await res.json();
  const raw: string = data?.choices?.[0]?.message?.content ?? "";
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripFences(raw));
  } catch {
    return NextResponse.json(
      { error: "TRIAGE_FAILED", message: "The model did not return valid JSON." },
      { status: 502 },
    );
  }
  const triage = sanitize(parsed);
  if (!triage) {
    return NextResponse.json(
      { error: "TRIAGE_FAILED", message: "The model response was missing required fields." },
      { status: 502 },
    );
  }
  return NextResponse.json({ ...triage, model: MODEL });
}
