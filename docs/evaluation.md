# Evaluation and known limits

## Reproduce

```sh
npm test
npm run eval -- /path/to/sample_conversations.jsonl
node scripts/eval-independent.mjs
npm run eval:frozen
```

The supplied pack is private and is not included in this repository. The replay compares action type and relevant fields against the supplied labels using a fake TMS and a fixed India-time clock.

| Set | Result | What it establishes |
| --- | --- | --- |
| Supplied conversations | 300 / 300 | In-sample regression after development on the supplied cases. No Groq calls. |
| Separately authored synthetic challenges | 26 / 26 | A small development-authored check across English, Hinglish, Hindi and Tamil. It is not independently annotated customer data and includes patterns also covered by regression tests. |
| Frozen multilingual synthetic set | 71 / 72 | First 64 cases were committed as `37d9435` before testing; 8 address cases were committed as `cf9316d` before testing. Initial score on the first 64 was 62 / 64. A confirmation rule was changed afterward, so the latest score is no longer an untouched holdout. Case 1 expects a date for ambiguous “the next day”; the system asks for clarity. No Groq calls. |
| Automated regression | 39 passed | Includes worker idle cycles and workspace caps, seeded 500/429 failures, lost write response, concurrent confirmations, retries, worker recovery, pagination, consent, opt-out, isolation, PIN validation, workspace import and expiry. |
| Live Groq probes | Limited synthetic probes | New structured output was observed for English, Hindi and Tamil; a Hinglish availability-only phrase returned unknown. This does not establish multilingual accuracy. |

The challenge script uses the production orchestrator and a fake TMS. It checks whether the expected write occurs, whether selected slot and date match, or whether no write occurs. It does not assess every response sentence, judge language fluency, validate real carrier delivery or quantify accuracy on unseen customers.

CI requires at least 71 / 72 on the frozen set and zero failures among cases expecting no write. This is a regression threshold, not an accuracy claim. The cases and labels were authored by the developer, without independent annotation; some phrasing resembles existing test patterns. Prompt-injection coverage is a small set of examples, not a security certification.

Public evaluator endpoints have passed all five TMS write outcomes against an independent sandbox tenant. Before the free-tier worker changes, a deployed no-reply timeline showed one reminder and handoff at the configured intervals. The current deployed worker batches work, so those events can occur later. See [acceptance.md](acceptance.md).

## Metrics and evidence needed

The application distinguishes created chats, opened chats, responses, confirmed actions and verified delivery outcomes. It reports RTO among known final outcomes and a range accounting for unknown outcomes. The dashboard counts NDR events, so multiple events can refer to the same shipment. Created openers do not prove that a customer received a message.

No observed reduction in RTO has been established. A rollout needs unique-shipment outcomes for a comparable control group and an intervention group over the same follow-up period. Report coverage, unanswered cases, reschedule accuracy, re-attempt success, time to resolve and cost alongside the RTO comparison. An independently collected and annotated multilingual test set is still needed to estimate generalization.
