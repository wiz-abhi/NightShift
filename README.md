# RetryLedger • NightShift
Would your webhook consumer do the work twice if the first acknowledgment went missing?

RetryLedger is a hackathon project to rehearse that failure against a disposable local fulfillment app. An Omega team will inspect an independent record of effects, route a narrow correction to Tirion and verify a fresh replay. A distinct legitimate action must still complete. No actual orders, payments or shipping labels are created.

**Project status: the initial crash-recovery pilot works on the local sample.** Install Node ≥22.18, run `npm ci`, then `npm run demo:crash`. The demo uses temporary local state and a fresh process; it does not contact a shipping provider. At the first public source snapshot, `npm test` discovered zero dedicated tests; see the [working evidence register](docs/EVIDENCE_REGISTER.md) for subsequent results. There is not yet a verified six-hour unattended run, passing main-branch quality gate, or completed submission. This is not a production webhook service.

- [Live plan, access gates, schedule and progress](PLAN.md)
- [Six candidate ideas and five independent reviewers' scores](research/selection.md)
- [Official NightShift event](https://www.wemakedevs.org/hackathons/nightshift)

Original project materials use the [MIT License](LICENSE). Third-party data and adapted material retain their applicable licenses and attribution. The intended build tool is Tirion; Lina and six Astra research/coordination helpers supported planning and independent review. Exact versions, commands and evidence will be added only after verified.
