# Pilot decisions

## Customer channel

The pilot uses a shareable web chat. It supports the brief's allowed WhatsApp-style interface and can be evaluated without a paid messaging account. Creating an opener does not deliver a notification to a customer. A production channel integration remains open.

## Judge access

Each full judging workspace receives a new sandbox tenant and a scoped session. Its NDRs import progressively. This lets reviewers exercise queue and TMS actions without overwriting another reviewer's workspace. The application retains workspace records for eight hours and removes them afterward once pending writes settle. The sandbox provider owns the external tenant lifecycle. To reduce free-tier load, at most two workspaces can be active, two can start in 24 hours and twelve in 30 days. The slower background worker can delay imports for hours; a full feed is not guaranteed before expiry.

## Conversation policy

Rules and templates handle known intents, confirmations, validation and replies. When rules return unknown, Groq receives an ordered projection of allowlisted words, topic labels and the pending action type, and returns typed intent and optional date/slot candidates. Unknown words and all numbers are redacted; this is conservative but can remove important context and is not a proof that no personal data can be inferred. The model cannot confirm or send TMS writes. All proposed actions still need deterministic validation and explicit customer confirmation.

## Failure recovery

A confirmed action is persisted before the TMS call. Retries use the saved idempotency key, and the application can inspect the shipment timeline to reconcile a lost response. This relies on the TMS implementation of idempotency. If a response remains uncertain, the operation stays pending rather than being presented as committed.

## Outcomes

The dashboard separates created chats, opens, replies, confirmed actions and known final deliveries. It counts NDR events and reports the range implied by unknown final outcomes. The pilot has no comparable untreated control group. A reduction in RTO cannot be established from these numbers.

## Evaluation

The 300 supplied conversations were used during development. The additional 26-case and 72-case challenges are synthetic and development-authored. The latter was frozen in Git before its first run; a confirmation rule was then changed based on its results. None establishes independently measured generalization. See [evaluation.md](evaluation.md) for limitations.
