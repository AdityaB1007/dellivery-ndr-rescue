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

The worker resumes paginated polling at the last committed page. Customer turns go through language detection, intent handling and structured validation. The agent proposes an action and requires confirmation. TMS writes are stored before dispatch and retried with the same idempotency key. The public evaluation hooks use the same conversation logic and the key supplied by the evaluator.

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
- The public customer-chat demo creates a fresh synthetic shipment in a separate sandbox tenant, uses shipment-scoped suppression and excludes demo conversations from the pilot ops queue. Public starts are limited to 30 per hour.
- Deterministic validation, templates and TMS execution limit what model output can change. Groq receives fixed topic labels, reducing exposure of private text but limiting its ability to interpret context.
- The app tracks observed final shipment statuses for 30 days and shows coverage and uncertainty bounds. The dashboard counts NDR events, which can include multiple events per shipment. A comparable control and unique shipment outcomes are needed to measure return reduction.
- Postgres transactions coordinate rate limits and durable state across the web service and worker. Vercel Hobby worker quotas and intermittent sandbox failures can delay background work.
- STOP is stored across the tenant's shipments for a contact and prevents subsequent automated or operator outreach. Customer data remains in the encrypted transcript and is not printed in operational logs.

The exact grader endpoints and setup instructions are in [README.md](README.md). Current verification and limitations are in [docs/acceptance.md](docs/acceptance.md).
