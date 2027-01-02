# Architecture

## Services and entry points

```mermaid
flowchart LR
    TMS[TMS sandbox] -->|NDR polling| Worker[Background worker]
    Judge[Judge] -->|independent workspace| Web[Next.js API]
    Customer[Customer web chat] --> Web
    Ops[Operations console] --> Web
    Evaluator[Automated evaluator] -->|evaluation hooks| Web
    Worker <--> DB[(Neon Postgres)]
    Web <--> DB
    Web --> Agent[Conversation orchestrator]
    Agent --> Rules[Rules and validation]
    Agent -->|allowlisted, redacted ordered words| Groq[Groq structured fallback]
    Agent -->|confirmed writes| TMS
    Worker -->|recover writes and status checks| TMS
```

The production web handler and daemon share Postgres. The local command runs the web server and worker together with SQLite or Postgres. The public workspace creates an independent official TMS sandbox tenant. Its feed imports progressively, so the first page is usable before the full scan completes. Evaluation hooks use the evaluator's own key and do not need an operator session.

| Entry point | Access and scope |
| --- | --- |
| `/api/eval/conversations` and `/api/eval/conversations/{id}/messages` | Enabled by `ENABLE_EVAL_API`. Uses the evaluator-supplied TMS key and the required JSON contract. |
| Customer chat | A shipment-specific bearer token is carried in the URL fragment and sent in the authorization header. |
| Full judge workspace | A new TMS tenant, a scoped encrypted HTTP-only session and an eight-hour lifetime. At most two may be active, two may be created in 24 hours and twelve in 30 days. |
| Private operations | A configured password establishes an eight-hour operator session for the pilot tenant. |

## Conversation and write lifecycle

1. The worker imports an NDR and persists the encrypted source, opener, and timeline event. The full workspace imports 50 records per page and records its next page.
2. A customer message is stored before interpretation. STOP is processed first. The normal path detects language, applies safety and intent rules, validates action fields, and asks the customer to confirm a proposed outcome.
3. Confirmation records a durable operation containing the exact encrypted payload and idempotency key before sending to TMS. The worker can recover a pending operation after a restart.
4. Acknowledged writes create a committed timeline event and confirmation message. After a lost response, the client retries with the same key and may inspect TMS state to reconcile. Duplicate prevention depends on the sandbox honoring its idempotency contract.
5. A customer who says STOP receives one acknowledgement. The app persists contact suppression and retries the TMS opt-out. Human takeover pauses automated replies. Releasing an unanswered conversation queues its latest customer message.

The app schedules one reminder and then handoff, each due after 30 minutes. Pilot and judge-workspace shipments start the timer when their customer chat opens, because importing a record does not deliver a message to a customer. The deployed worker sleeps for 20 minutes between batches, so reminders, handoffs, retry recovery and imports can run later than their due time; this is not a strict 30-minute service guarantee. The local worker runs continuously.

## Storage model

Postgres uses a `records` table keyed by kind and identifier, with a scope, JSON body and optional due time. SQLite uses the same logical model. Stored customer messages, shipment source and TMS credentials are encrypted. Keyed identifiers scope shipments and contacts to their tenant.

| Record kind | Responsibility |
| --- | --- |
| `tenant`, `conversation` | Encrypted TMS credential, shipment source, conversation state and ownership |
| `message`, `event` | Encrypted transcript and per-shipment timeline metadata |
| `operation`, `turn` | Write intent, encrypted payload, idempotency key, leases and replay results |
| `silence`, `handoff_reply`, `delivery_check` | Due reminders, released conversations and final-status observations |
| `suppression`, `brand` | Contact opt-out and per-brand tone, languages and actions |
| `budget`, `poll_cursor`, `workspace` | Per-tenant request budget, polling checkpoint, judge import state and expiry |

Workspace brands, shipments, conversations, opt-outs and TMS actions are scoped to the workspace tenant. An expired workspace is removed from the application database once no TMS write is pending. The external sandbox tenant is managed by the sandbox provider.

## Failures and observability

| Failure | Behavior |
| --- | --- |
| TMS 429 or 5xx | The client respects the shared per-key request budget and retries with backoff. Pending writes remain durable. |
| TMS write response lost | The same operation key is reused. A shipment read-back can reconcile a matching outcome. |
| Worker interruption | Pending operations and workspace import leases become eligible for another attempt. The pilot feed resumes from its committed page. |
| Unserviceable PIN or invalid slot | The agent requests a correction and does not commit the invalid action. |
| No customer response | One in-chat reminder is followed by handoff to the desk. |
| STOP or human takeover during a turn | Suppression and ownership are checked before publication and dispatch. An already-dispatched external request cannot be recalled. |

The ops timeline records decisions and write events. Worker heartbeat, polling errors and outstanding jobs are visible in ops. Customer chat links are bearer capabilities and should be shared only with the intended recipient.

## Trade-offs and measurement

- The web chat is an allowed demo channel. Links and reminders are not delivered to a customer's phone by this project.
- Deterministic templates, validation and explicit confirmation constrain model behavior. Groq receives an ordered allowlisted projection, topic labels and the pending action type; unknown words, numbers, URLs and email addresses are replaced before transmission. This reduces exposure but cannot guarantee that every allowed word is non-identifying, and omitted context may alter meaning. Model-produced date and slot candidates remain proposals, not consent. Accuracy on independently collected multilingual conversations is unmeasured.
- The 300 supplied conversations were used during development. The separately authored challenge set is synthetic and is not an independently annotated customer sample.
- Final outcomes are checked for 30 days. The dashboard reports known outcomes and bounds for unknowns. It counts NDR events, including repeated events for a shipment. A comparable control group and unique-shipment follow-up are necessary to measure a reduction in RTO.
- The worker limits TMS requests per key; this is not a Neon compute budget. The deployed worker processes bounded batches and then remains idle for 20 minutes to allow Neon to suspend, but interactive traffic and provider scaling can still exhaust free quotas. Importing a full workspace can take hours and may not finish before its eight-hour expiry, especially with multiple workspaces. See [free-tier operations](docs/free-tier-operations.md).

See [README.md](README.md) for setup and the evaluator contract and [docs/acceptance.md](docs/acceptance.md) for measured checks.
