# RetryLedger • NightShift
Would your webhook consumer do the work twice if the first acknowledgment went missing?

RetryLedger is a hackathon project to rehearse that failure against a disposable local fulfillment app. An Omega team will inspect an independent record of effects, route a narrow correction to Tirion and verify a fresh replay. A distinct legitimate action must still complete. No actual orders, payments or shipping labels are created.

**Project status: the initial crash-recovery pilot works on the local sample.** Install Node ≥22.18, run `npm ci`, then `npm run demo:crash`. The demo uses temporary local state and a fresh process; it does not contact a shipping provider. At the first public source snapshot, `npm test` discovered zero dedicated tests; see the [working evidence register](docs/EVIDENCE_REGISTER.md) for subsequent results. The [first substantive main revision passed its Sonar gate](research/evidence/sonar-0ad22e4.json). That result belongs only to that revision. There is not yet a verified six-hour unattended run or completed submission. This is not a production webhook service.

- [Live plan, access gates, schedule and progress](PLAN.md)
- [Example morning handover from a real compressed rehearsal and a separate crash test](research/round2/morning-fast-example.md). Both are clearly labeled; neither is six-hour proof.
- [Six candidate ideas and five independent reviewers' scores](research/selection.md)
- [Official NightShift event](https://www.wemakedevs.org/hackathons/nightshift)

Original project materials use the [MIT License](LICENSE). Third-party data and adapted material retain their applicable licenses and attribution. Tirion is the primary coding tool for the runtime and its integrations. [Contribution provenance](docs/PROVENANCE.md) distinguishes sponsor-authored code, data, independent tests and evidence tools.
