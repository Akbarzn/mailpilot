"use client";

import { useEffect, useState } from "react";
import { SAMPLE_EMAIL } from "@/lib/sample-email";

const KEY_STORAGE = "mailpilot-groq-key";

type Category = "sales" | "support" | "billing" | "partnership" | "spam" | "other";
type Priority = "low" | "medium" | "high" | "urgent";
type Sentiment = "positive" | "neutral" | "negative";

interface ActionItem {
  task: string;
  deadline: string | null;
}

interface TriageResult {
  category: Category;
  priority: Priority;
  sentiment: Sentiment;
  summary: string;
  actionItems: ActionItem[];
  draftReplies: { formal: string; friendly: string; concise: string };
  model?: string;
}

type DraftTab = "formal" | "friendly" | "concise";

const PRIORITY_STYLE: Record<Priority, string> = {
  low: "bg-zinc-100 text-zinc-700",
  medium: "bg-amber-100 text-amber-800",
  high: "bg-orange-100 text-orange-800",
  urgent: "bg-red-100 text-red-800",
};

const CATEGORY_STYLE: Record<Category, string> = {
  sales: "bg-emerald-100 text-emerald-800",
  support: "bg-indigo-100 text-indigo-800",
  billing: "bg-yellow-100 text-yellow-800",
  partnership: "bg-violet-100 text-violet-800",
  spam: "bg-zinc-200 text-zinc-600",
  other: "bg-zinc-100 text-zinc-700",
};

const SENTIMENT_STYLE: Record<Sentiment, string> = {
  positive: "bg-green-100 text-green-800",
  neutral: "bg-zinc-100 text-zinc-700",
  negative: "bg-rose-100 text-rose-800",
};

const DRAFT_LABELS: Record<DraftTab, string> = {
  formal: "Formal",
  friendly: "Friendly",
  concise: "Concise",
};

export default function Home() {
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<TriageResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [draftTab, setDraftTab] = useState<DraftTab>("formal");
  const [copied, setCopied] = useState(false);
  const [checked, setChecked] = useState<boolean[]>([]);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookStatus, setWebhookStatus] = useState("");
  const [webhookSending, setWebhookSending] = useState(false);

  useEffect(() => {
    try {
      setApiKey(localStorage.getItem(KEY_STORAGE) ?? "");
    } catch {
      /* ignore */
    }
  }, []);

  function saveKey(key: string) {
    setApiKey(key);
    try {
      if (key.trim()) localStorage.setItem(KEY_STORAGE, key.trim());
      else localStorage.removeItem(KEY_STORAGE);
    } catch {
      /* ignore */
    }
  }

  function loadSample() {
    setEmail(SAMPLE_EMAIL);
    setResult(null);
    setError("");
    setWebhookStatus("");
  }

  async function triage() {
    if (!email.trim() || loading) return;
    setError("");
    setResult(null);
    setWebhookStatus("");
    setLoading(true);
    try {
      const res = await fetch("/api/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          apiKey: apiKey.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || `Request failed (${res.status})`);
      setResult(data as TriageResult);
      setChecked(new Array((data.actionItems ?? []).length).fill(false));
      setDraftTab("formal");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setLoading(false);
    }
  }

  async function copyDraft() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.draftReplies[draftTab]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy to clipboard.");
    }
  }

  async function sendToWebhook() {
    if (!result || !webhookUrl.trim() || webhookSending) return;
    setWebhookSending(true);
    setWebhookStatus("");
    try {
      const res = await fetch(webhookUrl.trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const text = await res.text().catch(() => "");
      setWebhookStatus(
        `HTTP ${res.status} ${res.statusText}${text ? ` — ${text.slice(0, 200)}` : ""}`,
      );
    } catch (e) {
      setWebhookStatus(
        `Failed to reach webhook: ${e instanceof Error ? e.message : "unknown error"}`,
      );
    } finally {
      setWebhookSending(false);
    }
  }

  const payload = result
    ? {
        event: "email.triaged",
        triagedAt: new Date().toISOString(),
        ...result,
      }
    : null;

  return (
    <main className="min-h-screen bg-zinc-50 text-zinc-900">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight">MailPilot</h1>
            <p className="text-sm text-zinc-500">
              AI email triage — classify, prioritize, and draft replies with Groq
            </p>
          </div>
          <button
            onClick={() => setShowSettings((s) => !s)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium hover:bg-zinc-100"
          >
            {apiKey ? "API key saved ✓" : "Settings: API key"}
          </button>
        </div>
        {showSettings && (
          <div className="mx-auto max-w-6xl px-4 pb-4">
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4">
              <label className="block text-sm font-medium">Groq API key</label>
              <p className="mt-1 text-xs text-zinc-500">
                Used only for your requests. Stored in your browser only, never on the
                server. Get a free key at console.groq.com/keys. If the server has
                GROQ_API_KEY set, you can leave this empty.
              </p>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => saveKey(e.target.value)}
                placeholder="gsk_..."
                className="mt-2 w-full max-w-md rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}
      </header>

      <div className="mx-auto grid max-w-6xl gap-4 px-4 py-6 lg:grid-cols-2">
        <section className="h-fit rounded-xl border border-zinc-200 bg-white p-4">
          <h2 className="font-semibold">1. Email</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={loadSample}
              className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Load sample email
            </button>
            <button
              onClick={() => {
                setEmail("");
                setResult(null);
                setError("");
                setWebhookStatus("");
              }}
              className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-100"
            >
              Clear
            </button>
          </div>
          <textarea
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            rows={14}
            placeholder="Paste an email here — headers and body..."
            className="mt-3 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm"
          />
          <button
            onClick={triage}
            disabled={loading || !email.trim()}
            className="mt-3 w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {loading ? "Triaging…" : "Triage this email"}
          </button>
          {error && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
          )}
          <div className="mt-4">
            <h3 className="text-sm font-medium text-zinc-500">How it works</h3>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-zinc-600">
              <li>Groq (openai/gpt-oss-20b) classifies the email and returns strict JSON.</li>
              <li>You get a category, priority, sentiment, summary, and action items.</li>
              <li>Three reply drafts are ready to copy — formal, friendly, or concise.</li>
              <li>The automation payload is the same JSON an automation platform would receive.</li>
            </ol>
          </div>
        </section>

        <section className="rounded-xl border border-zinc-200 bg-white p-4">
          <h2 className="font-semibold">2. Triage result</h2>
          {!result && !loading && (
            <p className="mt-3 rounded-lg bg-zinc-50 p-4 text-sm text-zinc-500">
              No triage yet. Paste an email (or load the sample) and click “Triage this
              email”.
            </p>
          )}
          {loading && (
            <p className="mt-3 rounded-lg bg-zinc-50 p-4 text-sm text-zinc-500">Thinking…</p>
          )}
          {result && (
            <div className="mt-3 space-y-4">
              <div className="flex flex-wrap gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${CATEGORY_STYLE[result.category]}`}
                >
                  {result.category}
                </span>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${PRIORITY_STYLE[result.priority]}`}
                >
                  {result.priority} priority
                </span>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${SENTIMENT_STYLE[result.sentiment]}`}
                >
                  {result.sentiment} sentiment
                </span>
              </div>

              <div>
                <h3 className="text-sm font-medium text-zinc-500">Summary</h3>
                <p className="mt-1 text-sm leading-relaxed">{result.summary}</p>
              </div>

              <div>
                <h3 className="text-sm font-medium text-zinc-500">Action items</h3>
                {result.actionItems.length === 0 ? (
                  <p className="mt-1 text-sm text-zinc-500">No action items.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {result.actionItems.map((item, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={checked[i] ?? false}
                          onChange={() =>
                            setChecked((c) => {
                              const next = [...c];
                              next[i] = !next[i];
                              return next;
                            })
                          }
                          className="mt-0.5 h-4 w-4 accent-indigo-600"
                        />
                        <span className={checked[i] ? "text-zinc-400 line-through" : ""}>
                          {item.task}
                          {item.deadline && (
                            <span className="ml-2 rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-700">
                              due {item.deadline}
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium text-zinc-500">Draft reply</h3>
                  <button
                    onClick={copyDraft}
                    className="rounded-lg border border-zinc-300 px-3 py-1 text-xs font-medium hover:bg-zinc-100"
                  >
                    {copied ? "Copied ✓" : "Copy"}
                  </button>
                </div>
                <div className="mt-2 flex gap-1 rounded-lg bg-zinc-100 p-1">
                  {(Object.keys(DRAFT_LABELS) as DraftTab[]).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setDraftTab(tab)}
                      className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium ${
                        draftTab === tab
                          ? "bg-white text-zinc-900 shadow-sm"
                          : "text-zinc-500 hover:text-zinc-700"
                      }`}
                    >
                      {DRAFT_LABELS[tab]}
                    </button>
                  ))}
                </div>
                <p className="mt-2 whitespace-pre-wrap rounded-lg bg-zinc-50 p-3 text-sm leading-relaxed">
                  {result.draftReplies[draftTab]}
                </p>
              </div>

              <div>
                <h3 className="text-sm font-medium text-zinc-500">Automation payload</h3>
                <p className="mt-1 text-xs text-zinc-500">
                  The JSON an automation platform (n8n, Zapier, Make) would receive for
                  this email.
                </p>
                <pre className="mt-2 max-h-72 overflow-auto rounded-lg bg-zinc-900 p-3 font-mono text-xs text-zinc-100">
                  {JSON.stringify(payload, null, 2)}
                </pre>
                <div className="mt-2 flex gap-2">
                  <input
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://your-webhook-url (optional)"
                    className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                  />
                  <button
                    onClick={sendToWebhook}
                    disabled={webhookSending || !webhookUrl.trim()}
                    className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
                  >
                    {webhookSending ? "Sending…" : "Send to webhook"}
                  </button>
                </div>
                {webhookStatus && (
                  <p className="mt-2 rounded-lg bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-700">
                    {webhookStatus}
                  </p>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      <footer className="mx-auto max-w-6xl px-4 pb-6 text-center text-xs text-zinc-400">
        Built by Akbar Zaelani Nugroho · Next.js + Groq · Triage is strict JSON from
        openai/gpt-oss-20b, no database.
      </footer>
    </main>
  );
}
