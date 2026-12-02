---
name: security-review
description: Review an authorised website change using its existing controls, trust boundaries and business invariants. Do not modify controls or run external scans.
---
Read site profile, change scope and control register. No real secrets/patient data.
1. Identify assets, data flows, entry points and browser/edge/app/service/CI trust.
2. State abuse goals and required business invariants for relevant features.
3. Inspect auth/ownership, input, side effects, caches, state, secrets, dependencies,
   CI, private previews and response headers as applicable.
4. Propose safe direct-request, replay, concurrency and failure tests as relevant.
5. Separate confirmed defects, hypotheses, unknowns and non-applicable controls.
6. Record evidence, impact, mitigation, owner, test and recovery.
No installs, external scans, production mutation, secret disclosure or safeguard
removal without explicit reviewed scope. Clean scans are not proof of security.
