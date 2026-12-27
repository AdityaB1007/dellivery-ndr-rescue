# Architecture

```text
TMS NDR feed --poll--> Vercel worker --persist--> Neon Postgres
                            |                         |
                            v                         v
                  conversation orchestrator <--> web API
                      |          |                  |
                intent rules    jobs          customer web chat
                and Groq        |             and ops console
                      |         |
                      +---- TMS write-back
```

The worker resumes paginated polling at the last committed page. Customer turns go through language detection, intent handling and structured validation. The agent proposes an action and requires confirmation. TMS writes are stored before dispatch and retried with the same idempotency key. The public evaluation hooks use the same conversation logic and the key supplied by the evaluator. The local instance runs the same web handler and worker in one process and can store state in SQLite.

## Data model

Neon stores records in a shared `records` table keyed by kind and identifier, with a scope, JSON body and optional due time. Sensitive conversation content and TMS tenant keys are encrypted in stored values. Relevant record kinds include:

| Record | Purpose |
| --- | --- |
| tenant and conversation | Encrypted TMS credentials, shipment source, language, status and current state |
| message and event | Encrypted transcript and shipment timeline metadata |
| operation and turn | Durable action payload, idempotency key, retry state and request replay |
| silence, handoff_reply and delivery_check | Scheduled reminders, resumed handoffs and final-status observations |
| suppression and brand | Contact opt-out and per-brand languages, tone and actions |
| budget, poll_cursor and system | Shared TMS request budget, polling checkpoint and worker health |

## Trade-offs

- The free-standing web chat is allowed by the assignment and can be shared for a demo. It does not deliver a link or reminder to a customer who has not received the link.
- The public customer-chat demo creates synthetic shipments in a separate sandbox tenant, uses shipment-scoped suppression and excludes demo conversations from the pilot ops queue. Public starts are limited to 90 shipments per hour.
- Deterministic validation, templates and TMS execution limit what model output can change. Groq receives fixed topic labels, reducing exposure of private text but limiting its ability to interpret context.
- The app tracks observed final shipment statuses for 30 days and shows coverage and uncertainty bounds. The dashboard counts NDR events, which can include multiple events per shipment. A comparable control and unique shipment outcomes are needed to measure return reduction.
- The dashboard counts posted openers, opened chats, and customer replies separately. Cost per rescue reports the recorded pilot integration spend of ₹0 and an optional estimate supplied through `ESTIMATED_PILOT_RUPEES`.
- Postgres transactions coordinate rate limits and durable state across the web service and worker. Vercel Hobby worker quotas and intermittent sandbox failures can delay background work.
- STOP records tenant-wide contact suppression and its acknowledgement in one transaction. Reminders and operator replies check suppression before publishing. The worker retries the current shipment's TMS opt-out.
- Customer links carry the access token in the URL fragment. The browser sends it in the authorization header. Customer data stays in the encrypted transcript.

The exact grader endpoints and setup instructions are in [README.md](README.md). Current verification and limitations are in [docs/acceptance.md](docs/acceptance.md).
