# Dellivery NDR Rescue

A failed shipment enters a WhatsApp-style web inbox through the TMS poller. The customer can confirm another delivery slot, correct the address, ask for prepaid payment, or confirm a return. The same conversation logic serves the grader and the web chat. The operations queue shows responses, write-back history, handoffs, and brand settings.

**[Open the live sandbox app](https://dellivery-ndr-rescue-sage.vercel.app/)** · [Architecture](ARCHITECTURE.md) · [Evaluation details](docs/evaluation.md) · [Acceptance evidence](docs/acceptance.md)

## Live sandbox demo

Open [the deployed app](https://dellivery-ndr-rescue-sage.vercel.app/) and select **Start full workspace**. The app creates an independent TMS sandbox tenant and progressively loads its NDR feed into the complete operations console. Select a shipment, open its customer chat, propose and confirm an action, and inspect the timeline. Filters, metrics, takeover, operator actions and per-brand settings are available. The workspace expires after eight hours.

For a shorter experience, choose a delivery issue and language and select **Start demo**. This creates up to three synthetic shipments in a separate sandbox tenant. Open a customer chat in another tab, propose a change, and confirm it to exercise the agent, timeline and sandbox write-back without an ops login.

To inspect the full operations queue, select **Run full operations locally** for setup instructions, then sign in to your local instance using an operator name and your chosen `OPS_PASSWORD`. An operator can open and share a shipment's customer chat, take over, and inspect the TMS write timeline.

The web chat link is shared manually. Creating a chat does not establish message delivery to the customer. A real rollout needs an approved delivery channel.

![Live app landing page](docs/screenshots/home.png)
![Synthetic customer chat](docs/screenshots/chat.png)

## How it works

```mermaid
flowchart LR
  TMS[TMS sandbox] -->|poll NDR pages| Worker[Background worker]
  Worker --> Store[(Postgres or SQLite)]
  Store --> Agent[Conversation orchestrator]
  Agent -->|redacted allowlisted context| Model[Optional Groq fallback]
  Agent --> Chat[WhatsApp-style web chat]
  Agent -->|confirmed, idempotent write| TMS
  Store --> Ops[Ops queue, timeline and metrics]
  Ops -->|takeover and brand rules| Agent
```

The model proposes intent and optional date/slot candidates; deterministic code validates them, checks brand permissions and serviceability, and requires an explicit customer confirmation. Write attempts are persisted and retried with the same idempotency key. The grader uses its own TMS key via the exact endpoints below. See [ARCHITECTURE.md](ARCHITECTURE.md) for data model, recovery and trade-offs.

## Evidence at a glance

| Check | Result and limit |
| --- | --- |
| Supplied pilot replay | 300 / 300; used during development and run without model calls. |
| Frozen synthetic multilingual benchmark | 71 / 72; frozen before first use, but one rule was subsequently adjusted. One ambiguous date case remains unresolved. No model calls. |
| Regression and fault checks | 32 tests passed, including seeded 500/429s, lost write response, concurrent confirmations, worker recovery and tenant isolation. |
| Live sandbox | All five grader write outcomes passed; two workspaces rejected cross-access; one workspace imported 2,000 records. |
| Real-world impact | No controlled measurement of reduced returns or independent customer-language accuracy yet. |

See [evaluation notes](docs/evaluation.md) for methodology and limitations. CI runs the build, regressions and both public synthetic evaluation sets on pushes and pull requests.

## Run the local instance

Use Node 24 and a dedicated TMS sandbox tenant. Copy `.env.example` to `.env`, then set `TMS_API_KEY`, a random `APP_SECRET` of at least 32 characters, and your own `OPS_PASSWORD`. From this directory, run:

```sh
npm ci
npm run local
```

Open **http://127.0.0.1:3000/ops** and sign in with an operator name and your configured password. The command starts the web server and worker together. The worker imports your tenant's NDR feed, and the console gives you the queue, customer chat links, takeover, replies, TMS writes, metrics, and brand settings.

Leave `DATABASE_URL` empty to use SQLite at `.data/local.sqlite`. Set `LOCAL_DB` and reuse your original `APP_SECRET` if you already have a local database backed by the same TMS tenant. For Postgres, install dependencies with `npm install` and set `DATABASE_URL` to a database dedicated to your local instance. An optional `GROQ_API_KEY` enables model fallback.

## Feature status

| Feature | Status |
| --- | --- |
| TMS polling, pagination, rate limiting, retries, idempotent writes and timeline | Implemented. The deployed grader has verified all five sandbox write outcomes. |
| English, Hinglish, Hindi and Tamil chat, address serviceability, prepaid, STOP and human takeover | Implemented. A deployed synthetic handoff and reschedule was verified through the chat and ops APIs. |
| One reminder and ops handoff | Implemented. One deployed no-reply timeline showed both 30-minute stages. The reminder appears in the web chat. |
| Ops metrics, brand configuration and evaluation | Implemented. Final-outcome coverage and unknowns are shown. A reduction in RTO has not been measured. |
| Customer link delivery | Manual sharing for the demo. Automated outbound delivery is not integrated. |
| Voice fallback | Not implemented. |

## AI usage log

- OpenAI Codex was used during development for implementation, reviews, tests, documentation and deployment assistance. Test results and limitations are recorded in [docs/acceptance.md](docs/acceptance.md).
- The running agent uses deterministic validation and response templates. When rules cannot classify a message, Groq can return structured intent and date/slot candidates from an ordered allowlisted vocabulary projection, topic labels and the pending action type. Unknown words and numbers are redacted locally. This reduces exposure but cannot guarantee that allowed words are non-identifying or that omitted context preserves meaning. Model output never supplies consent or executes TMS actions.

## Architecture

See [Architecture](ARCHITECTURE.md) for the worker, storage, TMS writes, and contact suppression, and [pilot decisions](docs/decisions.md) for scope and trade-offs.

## Tests and evaluation

```sh
npm test
npm run eval -- /path/to/sample_conversations.jsonl
node scripts/eval-independent.mjs
npm run eval:frozen
```

The replay uses the supplied private conversations and an in-memory fake TMS. It checks action payloads, silence handling, pincode rejection, and STOP, and reports accuracy by language and action. Use `--from=0 --to=100` to run a subset.

The 72-case set is synthetic and developer-authored. Its CI gate requires at least 71 passes and no failures among expected no-write cases; it is a regression threshold, not an independent accuracy estimate. The 300 supplied records are not committed, so their replay runs locally rather than in public CI.

## Cost assumptions

The intended pilot uses free allowances for GitHub, Vercel, Neon and the optional Groq API. Availability and quotas are provider-controlled; exceeding an allowance can interrupt service or require a paid plan, so zero cost is not guaranteed for every workload. This deployment has a six-new-workspaces-per-hour cap, and a full feed can take several minutes to import when workspaces share the worker. Cost per rescued shipment requires actual provider spend and verified rescued shipments; neither a production cost nor a measured RTO reduction is claimed here.

See the [discovery note](docs/discovery.md), [evaluation notes](docs/evaluation.md), and [acceptance report](docs/acceptance.md).

## Free deployment and live checks

1. Create a dedicated TMS sandbox tenant with `POST https://d2fx6o52qv8n2b.cloudfront.net/v1/sandbox/tenants` and a JSON body such as `{"name":"Dellivery NDR Rescue demo"}`. Use a different tenant for live grader verification.
2. In a network-enabled checkout, run `npm install`, commit the generated lockfile, run `npm test` and `npm run build`, then publish the code to a new public GitHub Free repository. Keep the client brief, kickoff transcript, original data, local database, and credentials out of version control.
3. Import the repo into Vercel Hobby. Set Next.js and Node 24 for the production deployment. Configure `DATABASE_URL` with a Neon Postgres connection that can create the `records` table, `APP_SECRET` with at least 32 random characters, `OPS_PASSWORD`, and the pilot `TMS_API_KEY`. Set `ENABLE_EVAL_API=true` on the grader deployment and add `GROQ_API_KEY` if you want model fallback. Check `/api/health` for advancing `workerAt` and `polledAt` values.
   To enable the public customer-chat demo, create a separate TMS sandbox tenant and set its key as `DEMO_TMS_API_KEY`. The demo is limited to 90 synthetic shipment creations per hour, with up to three per demo session. Its conversations are excluded from the pilot ops queue. Set `JUDGE_WORKSPACE_ENABLED=true` to enable independent full workspaces on the official sandbox. Workspace creation is limited to six per hour.
4. The public grader routes use the JSON formats below. Test them without Vercel login or a protection-bypass header. The ops console uses its separate sign-in. A booth demo can open a fresh shipment from the queue and share its customer link.
5. Run `npm run live:check` with `LIVE_APP_URL`, `LIVE_EVAL_TMS_KEY`, and, if needed, `LIVE_CHECK_PINCODE` for a serviceable six-digit PIN. This creates synthetic NDRs in the challenge sandbox and inspects the real shipment timeline for the five write outcomes. Run `npm run live:check -- --worker` with `LIVE_APP_URL`, `LIVE_PILOT_TMS_KEY` (the daemon's sandbox tenant), and `LIVE_OPS_PASSWORD`. Close all app tabs during the worker check. It takes about 70 minutes at the real timer settings and checks for one reminder and ops handoff. Publish the result only after both gates pass.

```text
POST /api/eval/conversations
{"awb":"<sandbox AWB>","tms_api_key":"<sandbox tenant key>"}
→ {"conversation_id":"<id>","messages":[{"text":"…"}]}

POST /api/eval/conversations/<id>/messages
{"text":"Tomorrow morning, please"}
→ {"messages":[{"text":"…"}]}
```

The grader reply follows the TMS action. During a prolonged outage, a retryable error leaves the action durable for reconciliation. A lost response to an already committed write is retried with the saved idempotency key.

See [Vercel Daemon configuration](https://vercel.com/docs/daemons/config-reference), [Neon Free limits](https://neon.com/docs/introduction/plans), and [Groq Free limits](https://console.groq.com/docs/rate-limits).
