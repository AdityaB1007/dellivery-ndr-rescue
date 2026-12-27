# Dellivery NDR Rescue

A failed shipment enters a WhatsApp-style web inbox through the TMS poller. The customer can confirm another delivery slot, correct the address, ask for prepaid payment, or confirm a return. The same conversation logic serves the grader and the web chat. The operations queue shows responses, write-back history, handoffs, and brand settings.

## Live sandbox demo

Open [the deployed app](https://dellivery-ndr-rescue-sage.vercel.app/) and select **Try customer chat**. This opens a fresh synthetic shipment in a separate TMS sandbox tenant and shows its demo operations view. Open its customer chat in another tab, propose a delivery slot, and confirm it to exercise the agent, timeline, and sandbox write-back without an ops login. The demo operations view supports takeover, release, replies and confirmed outcomes for that synthetic shipment.

To inspect the full operations queue, select **Open operations** and sign in using an operator name and the configured deployment `OPS_PASSWORD`. An operator can open and share a shipment's customer chat, take over, and inspect the TMS write timeline.

The web chat link is shared manually. Creating a chat does not establish message delivery to the customer. A real rollout needs an approved delivery channel.

## Run the local demo

Use Node 24. From this directory, run:

```sh
npm run local
```

Open **http://127.0.0.1:3000** for five synthetic shipment chats. Sign in at **/ops** with any operator name and the demo password **demo-delivery**. Use the queue to claim a shipment, reply, write a confirmed outcome, and open the customer chat in a second tab. The local command starts both the app and worker and keeps state in `.data/pilot.sqlite`. It needs no installed npm packages or external accounts.

To use your own TMS sandbox with the complete operations console, install dependencies with `npm install`, copy `.env.example` to `.env`, set your sandbox `TMS_API_KEY`, a random `APP_SECRET` of at least 32 characters, and your own `OPS_PASSWORD`. For local SQLite set `LOCAL_SQLITE=true`. Leave `DATABASE_URL` empty unless using Postgres. Run `npm run local` and open `http://127.0.0.1:3000/ops`. The worker imports the sandbox NDR feed and the ops console signs in with the password you configured. An optional `GROQ_API_KEY` enables the model fallback.

For a short local silence demo, set `DEMO_MODE=true` and `DEMO_SILENCE_MS=5000` in `.env` and use a fresh local database path through `LOCAL_DB`. A silent chat gets one reminder, then moves to the handoff queue five seconds later. Normal deployments use 30 minutes for each interval.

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
- The running agent uses deterministic validation and response templates. Groq is an optional fallback for intent classification when rules return an unknown intent. The model receives fixed topic labels and the proposed action type. The application validates actions and requires customer confirmation before writing to TMS.
- The 300 supplied examples and the 24 newly authored synthetic examples passed deterministic replay with zero model turns. Five additional synthetic Groq intent probes passed across the supported languages. Broader independent customer evaluation remains open.

## Architecture

```text
TMS poll → durable NDR and chat → customer reply → validated and idempotent TMS write
                     ↓                                      ↓
         reminder / handoff jobs               shipment timeline and ops queue
```

The web handler and daemon share the Postgres-backed conversation orchestrator. The DB enforces a shared request budget and persists the exact action payload and idempotency key before dispatch. The worker can recover a write after a restart. A masked vocabulary projection is used when a turn needs Groq. Templates handle outputs and the app owns validation and action execution. Customer chat links carry their access token in the URL fragment, and the client sends it in an authorization header.

STOP immediately records tenant-level suppression for the contact across shipments. The acknowledgement and suppression are committed together. Operator replies and automated reminders check suppression in the same transaction as publishing the message. The current shipment's TMS opt-out is retried durably.

The ops metrics distinguish opener posted, chat opened, and customer responded. RTO and re-attempt success require known TMS delivery outcomes. The dashboard presents committed actions as provisional and verified deliveries separately. The actual pilot integration spend is ₹0. Supply an explicit estimate through `ESTIMATED_PILOT_RUPEES` to display a separate estimated cost per rescue.

## Tests and evaluation

```sh
npm test
npm run eval -- /path/to/sample_conversations.jsonl
npm run eval -- /path/to/sample_conversations.jsonl --groq
npm run eval -- --unseen
```

The rule-based replay uses an isolated synthetic shipment and injected IST clock. It checks action payloads, both scheduled silence stages, pincode rejection ordering, STOP, and safety behaviors. Results include outcome accuracy by language and action. The Groq run needs a Groq Free key in `.env`. Only ambiguous turns use Groq. Use `--from=0 --to=100` to run a bounded group. Model coverage and call limits are reported separately from accuracy. Keep the supplied fixtures private and enable Groq Zero Data Retention in the Groq Console.

The separate `--unseen` set contains 24 newly authored synthetic conversations, six per language. These are development checks rather than independently collected customer conversations. The report shows how many turns reached Groq.

The dashboard displays final-outcome coverage, RTO among known outcomes, and lower and upper bounds across NDR events. Multiple events for the same shipment are counted separately. Outcomes without a known result remain unknown, including those still outstanding after the 30-day tracking window. The sandbox alone cannot establish that returns were reduced. For a rollout, obtain final shipment counts over the same follow-up window for an intervention group and a comparable control group. Run `node scripts/compare-outcomes.mjs path/to/aggregate.json` with aggregate counts in this form:

```json
{"intervention":{"eligible":0,"delivered":0,"rto":0},"comparison":{"eligible":0,"delivered":0,"rto":0}}
```

The comparison reports missing outcomes and bounds. Its difference is descriptive, and a causal conclusion needs an appropriate control and assignment process. Use unique shipments rather than NDR events when preparing the aggregate counts.

See the [discovery note](docs/discovery.md) and the [acceptance report](docs/acceptance.md).

## Free deployment and live checks

1. Create a dedicated TMS sandbox tenant with `POST https://d2fx6o52qv8n2b.cloudfront.net/v1/sandbox/tenants` and a JSON body such as `{"name":"Dellivery NDR Rescue demo"}`. Use a different tenant for live grader verification.
2. In a network-enabled checkout, run `npm install`, commit the generated lockfile, run `npm test` and `npm run build`, then publish the code to a new public GitHub Free repository. Keep the client brief, kickoff transcript, original data, local database, and credentials out of version control.
3. Import the repo into Vercel Hobby. Set Next.js and Node 24 for the production deployment. Add a Neon Free Postgres connection string with permission to create the `records` table. Configure `DATABASE_URL`, a random `APP_SECRET` of at least 32 characters, a strong `OPS_PASSWORD`, the pilot `TMS_API_KEY`, and a free `GROQ_API_KEY` in Vercel Production environment variables. Keep `DEMO_MODE=false` and set `ENABLE_EVAL_API=true` for the grader deployment. The production deployment starts the 1 GiB daemon defined in `vercel.json`. Check `/api/health` for advancing `workerAt` and `polledAt` values.
   To enable the public customer-chat demo, create a separate TMS sandbox tenant and set its key as `DEMO_TMS_API_KEY`. The demo is limited to 30 starts per hour and its conversations are excluded from the pilot ops queue.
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
