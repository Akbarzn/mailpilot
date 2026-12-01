# MailPilot — AI email triage & reply drafting

Paste an email and get an AI triage: category, priority, sentiment, a short
summary, action items with deadlines, and three ready-to-send reply drafts
(formal, friendly, concise). The same triage result is exposed as an
automation payload (JSON) that can be sent to a webhook — the shape an
automation platform like n8n, Zapier, or Make would receive.

The triage comes from the Groq LLM API (`openai/gpt-oss-20b`) as strict JSON
(`response_format: json_object`), parsed defensively on the server.

## Run locally

```bash
npm install
cp .env.example .env   # put your Groq key in GROQ_API_KEY (optional)
npm run dev            # http://localhost:3000
```

Without `GROQ_API_KEY`, the app still works: paste a Groq API key in the
settings panel (the key is stored only in your browser and sent with each
request; it is never stored on the server). Get a free key at
https://console.groq.com/keys.

## How to use

1. Paste an email into the textarea, or click "Load sample email" to try a
   realistic client status-update request.
2. Click "Triage this email".
3. Read the badges, summary, and action-item checklist; pick a reply draft
   (Formal / Friendly / Concise) and copy it.
4. Optionally paste a webhook URL and click "Send to webhook" to forward the
   automation payload and see the HTTP status.

## API

`POST /api/triage` with `{ "email": string, "apiKey"?: string }` returns:

```json
{
  "category": "support",
  "priority": "high",
  "sentiment": "neutral",
  "summary": "...",
  "actionItems": [{ "task": "...", "deadline": "Friday 5:00 PM" }],
  "draftReplies": { "formal": "...", "friendly": "...", "concise": "..." },
  "model": "openai/gpt-oss-20b"
}
```

Errors: `400 MISSING_API_KEY` (no key anywhere), `400 EMPTY_EMAIL`,
`502 TRIAGE_FAILED` (the model did not return valid JSON), `GROQ_ERROR`
(Groq API passthrough).

## Deploy (Vercel)

Import this repo as a Vercel project and set the `GROQ_API_KEY`
environment variable. No other setup needed.

## Stack

Next.js (App Router) + Tailwind CSS. LLM calls go through the Groq
OpenAI-compatible API with plain `fetch` — no SDK, no database.

## Live demo
https://swift-delta-pjy7fu9-7gclktwju-akbarzns-projects.vercel.app
