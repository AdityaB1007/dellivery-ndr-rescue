# Acceptance report

## Local instance cleanup

The production build, 39 current regression tests, and all 300 supplied replay cases passed. A local HTTP smoke check with a stub TMS verified the redirect to operations, sign-in, queue access, and removal of the synthetic sample endpoint.

## Recorded verification

- Thirty-nine automated tests passed on Node 24. These cover the grader contract, free-tier scheduling and workspace limits, seeded transient faults, concurrent confirmation, response lost after commit, the sandbox reschedule timeline format, a 40-page and 2,000-event poll, retry and restart behavior, reminder and handoff, cross-shipment STOP, tenant isolation, workspace import and expiry, pincode validation, takeover and release, model-input masking, multilingual slot corrections, and verified final-status metrics.
- The HTTP smoke test reached the app and assets, saw the worker heartbeat, opened a Tamil customer chat, signed in to ops, loaded the queue, and completed a prepaid write through both grader hooks against the synthetic TMS.
- After dependencies were installed, the Next.js production build completed and the production server served the home, ops, chat, and static asset routes locally.
- The deterministic replay passed all 300 supplied cases against synthetic shipments. This is an in-pack result, with no model calls or live TMS writes.
- A separately authored set of 26 synthetic conversations passed in all four languages, with no model calls. These are development-authored examples and do not measure performance on independently collected customers.
- Fresh sandbox shipments completed re-attempt, address update, prepaid conversion, RTO, and opt-out through the conversation orchestrator. The corresponding live shipment state was read back. Public grader and browser verification remain separate release checks.
- A fresh sandbox shipment completed a reschedule through the local customer-chat HTTP endpoints. The customer received a proposal and confirmation, ops reported a committed write and resolved status, and the TMS returned a next attempt. The local grader endpoints also completed a separate live reschedule.
- Before its removal, an isolated synthetic demo was exercised in Edge. Operator takeover and release changed the displayed status, the customer received and confirmed a proposed slot, and ops showed the resolved conversation and committed-write timeline. The current public entry point is the full workspace.
- A separate fresh live sandbox shipment was rescheduled through the rendered Edge customer chat. The ops endpoint recorded the committed write and resolved status, and a TMS read-back confirmed the same date and morning slot.
- In a separate live sandbox tenant, the rendered browser flow rejected a malformed PIN, retained the address and landmark when the customer corrected it, and confirmed the address update. The prepaid flow also completed through the rendered browser.
- A fresh synthetic NDR in the deployed pilot tenant passed worker ingestion, takeover, a customer message, release, one agent proposal, customer confirmation, the ops write timeline, and TMS re-attempt read-back. This used the deployed HTTP endpoints.
- On the deployment, two independent full workspaces imported initial shipments; cross-workspace conversation access was rejected, and a rendered customer chat produced a committed TMS write. A separate sandbox tenant passed all five public grader write outcomes. Another workspace completed a 2,000-record import and reached ready; import was slow while other workspaces were active.

| Language | Passed |
| --- | ---: |
| English | 94 / 94 |
| Hinglish | 88 / 88 |
| Hindi | 69 / 69 |
| Tamil | 49 / 49 |

| Gold outcome | Passed |
| --- | ---: |
| Re-attempt | 97 / 97 |
| Address update | 55 / 55 |
| Prepaid | 31 / 31 |
| Return to origin | 26 / 26 |
| No reply | 21 / 21 |
| Polite close | 20 / 20 |
| Redirect | 18 / 18 |
| No promise | 17 / 17 |
| Opt-out | 15 / 15 |

## Release gates

| Check | Status |
| --- | --- |
| Install lockfile and production Next.js build | Passed locally. |
| Browser rendering | Passed for synthetic takeover and release and for a live sandbox customer-chat reschedule. The live ops timeline was verified through its authenticated endpoint. |
| Public GitHub repo and Vercel/Neon deployment | Passed. The source is public and the app and worker are deployed. |
| Optional Groq fallback | The revised structured schema was exercised with a small number of synthetic English, Hindi, Hinglish and Tamil prompts. This is not an accuracy evaluation; see [evaluation.md](evaluation.md). |
| Public grader, all five real TMS actions | Passed. An independent synthetic sandbox tenant exercised both public grader endpoints and verified the re-attempt, address update, prepaid conversion, RTO, and opt-out writes in TMS. The check also verified Hindi and Tamil reply scripts and suppression after STOP. |
| Production daemon, real reminder and handoff | A deployed no-reply shipment timeline showed one reminder after about 30 minutes and handoff about 30 minutes later. |

The sandbox does not supply a comparable untreated control cohort. A measured reduction in returns remains unverified. Commands and required configuration are in the [README](../README.md).
