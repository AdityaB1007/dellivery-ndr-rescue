# Dellivery NDR rescue pilot

## Users and current workflow

The 40-person NDR desk in Gurugram calls customers from a spreadsheet. It reaches about 35%, often after the courier has started the return process. About 18% of COD shipments fail on the first attempt. An RTO costs the brand ₹150–₹200 in freight.

Customers need to confirm or correct delivery details in their own language. Desk agents need a queue, the history of each failure, and a way to take over. The ops lead needs rescue, resolution, and cost metrics. The TMS team needs correct next-run instructions and protection against duplicate courier bookings.

## Pilot scope

Poll the sandbox NDR feed and open a shipment-scoped WhatsApp-style web chat. Support English, Hindi, Hinglish, and Tamil. Confirm a new slot, correct an address after checking the pincode, request a prepaid link from the TMS, or confirm return when appropriate. A silent customer gets one reminder, followed by ops handoff. Support manual takeover, a shipment timeline, per-brand settings, and a labeled replay of the 300 pilot conversations.

The pilot uses a web inbox and shareable shipment links. Posting an opener makes it available in that inbox. Customer opening and replying are separately observable. Production link distribution, courier operations, payments themselves, and real customer outreach sit outside this sandbox pilot.

## Measures

| Measure | Pilot measurement or four-week target |
| --- | --- |
| First outreach | Failed-attempt time to inbox opener. Target within 30 minutes. Report opens and replies separately. |
| RTO | RTOs divided by shipments with a known final result in the same cohort. Target below 24% from 31% on pilot brands. |
| Re-attempt success | Delivered re-attempts divided by completed re-attempts. Target above 70%. |
| Resolution time | Failed-attempt time to final disposition. Target median below two hours. |
| Rescue and cost | Track committed recovery actions and verified deliveries separately. Show actual spend per observed rescue and separately configured estimates. |

Sandbox results demonstrate the workflow. The four-week goals require a comparable live cohort and known delivery outcomes.

## Risks and controls

- The TMS may omit webhook events, return 500s, or lose a successful write response. Poll, budget requests per tenant key, persist write intent before dispatch, and retry with the same idempotency key.
- Customer language or intent may be uncertain. Use reviewed prompts for routine turns, clarify ambiguous requests, and let operators take over.
- Addresses, phone numbers, and free-form chat can contain PII. Keep these in the app, use an allowlisted projection for model requests, and store logs as event metadata.
- STOP suppresses further outreach for the customer in that tenant. A single direct acknowledgement is recorded, and the TMS opt-out is retried durably.
- Free-tier limits can interrupt chat interpretation or background jobs. Track worker heartbeats and model usage, keep a rules-based path, and verify the public grader and worker before release.
