# NightShift idea selection • December 23, 2026
Five specialists each gave separate five-part judgments. These are editorial estimates of what a strong execution could demonstrate, not judge ratings, measurements, or win probabilities. All had seen the original FirstRun proposal before the independent round. Within each cell: Tirion/Sonar /25, Omega /25, integration /20, trust /20, demo /10; total /100. Same weights for each reviewer. Timelines are the engineer's estimates after working model authorization.

| Concept | Engineering | Product | Rules | Judging QA | Demo | Average |
|---|---|---|---|---|---|---|
| A FirstRun (semantic docs) | 22/22/19/18/9 = 90 | 20/22/16/18/9 = 85 | 21/22/18/18/9 = 88 | 20/23/18/18/10 = 89 | 22/22/18/17/10 = 89 | 88.2 |
| B Consumer Witness (API behavior) | 20/21/18/16/9 = 84 | 21/21/17/16/8 = 83 | 22/22/18/19/8 = 89 | 23/23/19/18/9 = 92 | 23/22/18/17/8 = 88 | 87.2 |
| C Flake Witness (test-order pollution) | 23/23/19/16/8 = 89 | 21/22/17/17/8 = 85 | 23/24/19/18/9 = 93 | 22/24/18/18/9 = 91 | 20/23/16/15/8 = 82 | 88.0 |
| D ReplaySafe (SQLite migration) | 22/23/19/17/9 = 90 | 23/23/18/18/9 = 91 | 22/22/17/18/9 = 88 | 22/24/17/17/9 = 89 | 21/24/17/17/8 = 87 | 89.0 |
| E ConfigShadow (env/startup contract) | 21/20/18/15/8 = 82 | 20/18/16/16/8 = 78 | 20/21/16/17/9 = 83 | 19/20/17/17/8 = 81 | 20/21/16/16/8 = 81 | 81.0 |
| F RetryLedger (offline webhook effect) | 21/24/18/16/9 = 88 | 23/23/19/18/10 = 93 | 23/23/18/19/9 = 92 | 22/23/18/16/9 = 88 | 22/24/18/19/10 = 93 | 90.8 |

**Decision:** F leads raw mean (90.8) and integration (18.2). Product and demo favor it. The panel is not unanimous: compliance favors C, judges favor B on a strong real consumer contract and A without it, engineering ties A/D on merit and favors A's shorter preparation. The arithmetic alone is not the decision: F is the only frontrunner that scored so well while making an independent side effect, real in-flight crash, legitimate distinct action and honest refusal immediately visible. There was no sponsor-written implementation to throw away. If no separate durable witness is feasible, F loses its central claim; if its scheduled workload is just one replay loop, it does not give meaningful six-hour proof. A remains the one fallback.

| Concept | One proof for the demo | Would a real team leave it running? / scope trap | Est. to arm |
|---|---|---|---|
| A | Successful old command produces unusable records; a verified docs fix preserves two input records. | A real documentation drift problem, but Runme and runnable Markdown already exist. Needs proven output and real corpus, not typo lint. | 2–3h |
| B | Publicly compatible schema, but a known consumer loses a row. Show exactly which behavior changed. | Need independently specified stable expectation; intentional change is not an algorithmically provable regression. [Pact](https://docs.pact.io/) already verifies contracts. | 3–5h |
| C | A→B fails, B→A passes; fix only the leaking fixture, prove unseen order still checks actual behavior. | Honest time-consuming exploration on a trusted repo, but nondeterminism/commodity flake scenario makes a crisp demo harder. | 3–5h |
| D | Two database snapshots match schema but not data; witness records the lost row and HOLD. After a genuinely safe change, round-trip identities agree. | Only local copies and SQLite. No claims about actual cloud databases or safe production migrations. [Atlas migration linting](https://atlasgo.io/versioned/lint) is real prior art. | 3–4h |
| E | Example config starts the app yet silently selects wrong behavior; compare observed startup to declared spec. | Configuration data can contain secrets and promised defaults can be ambiguous; needs tightly bounded sample. [Envalid](https://github.com/af/envalid) handles basic startup validation already. | 2–4h |
| F | One local fulfillment event redelivered after missing acknowledgment: two fictitious labels before; one after, yet two distinct events still produce two intended results. | [Stripe documents duplicate deliveries](https://docs.stripe.com/webhooks#handle-duplicate-events). Show isolated side-effect sink, adjudicated conflicts and honest source-derived workload. [AWS Powertools](https://docs.aws.amazon.com/powertools/typescript/latest/features/idempotency/) already implements idempotency middleware; we test and fix handlers, not invent dedup. | 3–4h |

**No weighted “chance to qualify” penalty was invented.** If authorized tools arrive too late, fastest implementation outranks a 2–3-point forecast difference. At least 6 genuine hours must fit before the 23:59 IST cutoff; a long-run log, human-free run and timely submission are hard gates, not bonus scores.
