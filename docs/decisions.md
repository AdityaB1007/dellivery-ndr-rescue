# Pilot decisions

## Customer channel

The pilot uses a shareable web chat. It supports the brief's allowed WhatsApp-style interface and can be evaluated without a paid messaging account. Creating an opener does not deliver a notification to a customer. A production channel integration remains open.

## Judge access

Each full judging workspace receives a new sandbox tenant and a scoped session. Its NDRs import progressively. This lets reviewers exercise queue and TMS actions without overwriting another reviewer's workspace. The application retains workspace records for eight hours and removes them afterward once pending writes settle. The sandbox provider owns the external tenant lifecycle. A six-per-hour creation limit protects the free deployment.

## Conversation policy

Rules and templates handle known intents, confirmations, validation and replies. Groq classifies fixed topic labels only when rules return unknown. The model does not send TMS writes. An ambiguous message can lose useful context in the projection, so unfamiliar multilingual phrasing needs additional evaluation.

## Failure recovery

A confirmed action is persisted before the TMS call. Retries use the saved idempotency key, and the application can inspect the shipment timeline to reconcile a lost response. This relies on the TMS implementation of idempotency. If a response remains uncertain, the operation stays pending rather than being presented as committed.

## Outcomes

The dashboard separates created chats, opens, replies, confirmed actions and known final deliveries. It counts NDR events and reports the range implied by unknown final outcomes. The pilot has no comparable untreated control group. A reduction in RTO cannot be established from these numbers.

## Evaluation

The 300 supplied conversations were used during development. The additional 26-case challenge is synthetic and development-authored. Neither score establishes independently measured generalization. See [evaluation.md](evaluation.md) for what each check measures and its limitations.
