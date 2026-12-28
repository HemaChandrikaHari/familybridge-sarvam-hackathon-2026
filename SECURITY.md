# Security and release checklist
- [x] Dependency-free runtime, local-only binding, loopback Host allowlist, cross-origin denial and CSP.
- [x] Request size, audio duration/format, language, text length and consent validated server-side.
- [x] Server-only key, no request content logging, no retry or top-up, quota/payment errors disable.
- [x] Mock provider shape and failure tests, actual local HTTP endpoint tests.
- [x] Organizer free-credit balance and dedicated key verified; the account is on the free plan with no payments and deployment uses a persistent 30-request maximum. No purchase or top-up performed.
- [ ] Test actual microphone/file entry points in a browser with an installed compatible Chromium.
- [x] Initial local live QA validated both consented synthetic speech directions; check [observations and limitations](docs/LIVE_QA_2026-12-25.md).
- [x] Authorized public source sans credentials or personal audio; two labeled fictional synthetic recordings and a protected zero-cost reviewer demo.
- [ ] Follow final official contest rules and submission form. No final submission yet.

The optional speech endpoint shares request limits and fail-closed behavior; target language is allowlisted, reviewed text capped at 300 characters, and base64 audio bounded and RIFF/WAVE header-checked. No auto-upload, audio persistence, or user-voice cloning. Editing or clearing the output discards prior generated speech.

### Hosted reviewer safeguards

Separate code and API-key Worker secrets, same-origin POST only, credential digest comparison, explicit per-action consent, bounded JSON/WAV/audio, atomic D1 lifetime reservation (30 total), fail-closed DB errors and persistent provider-rejection pause. Static fictional examples remain available without a code. Server does not log raw content, uses no external telemetry, no automatic messages or playback, and serves CSP, referrer, framing and microphone permissions headers. Browser stores reviewer code in page memory only. No raw family content or user/account data is stored by the app; Sarvam handles the consented cloud processing under its own terms. This is a shared-code review demo, not a production account/identity or abuse-management system.

### Candidate recovery hardening (Dec 28, not deployed)
Locally verified 22/22 tests including five new bounded-response, disconnected quota, partial-upload and stale unlock regressions. Existing code/key boundary unchanged; 30-request lifetime D1 budget preserved; all simulated traffic in-memory. Credentials excluded from candidate, no new runtime package or upstream integration. Provider response byte ceilings and fixed request deadlines protect bounded memory and predictable failure. A late reservation may reduce remaining capacity without a provider request; intentionally fail closed. We have not certified production uptime, security, or unlimited scale.
