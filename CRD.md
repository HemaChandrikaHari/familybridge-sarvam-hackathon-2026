# CRD — Engineering constraints
Node 20+ standard library, zero dependencies for app runtime, loopback-only HTTP. No storage, no credentials in code, no auto-send or network fallback. Modern secure-context browser for mic/clipboard; importing audio is fallback. Hard cap 8 provider calls/session, single in-flight request and no retries. Explicit operator verification of free credit needed before a live trial. Reproduce tests with npm test. Browser smoke optional, not claimed passing.

## Hosted reviewer reliability review (Dec 28 candidate)
Review scope: current authorized source at GitHub main 5094c7e11d910d2f3e2e32bfe56ae82e0cdb6f29. Production homepage and app script SHA-256 matched; candidate not deployed. Applied saved defensive-release-review, agent-workflow-fit, zero-cost-app-toolkit and local TDD. No new dependencies/accounts, provider access, new keys, scans or live load.

| Finding | Severity | Evidence / mitigation |
|---|---|---|
| Provider body parsed wholly with no input-byte ceiling, provider fetch/body completion could hang in adapter mocks | Medium; verified local tests | 64 KiB response ceiling for STT/translation; 4.2 MB JSON envelope for already capped TTS, UTF-8 validation, abort and 25-second total deadline, no retry. |
| Stalled D1 reservation could wedge request | Medium; verified local test | 4-second deadline on budget/reserve/lock. Return 503; no provider call on uncertain reservation. Late reservation may consume allowance, never refund or assume success. |
| Incomplete client body could hang before validation | Medium; verified local test | 10-second read deadline, 408; unchanged 1.3 MB cap, no quota spent. |
| Older successful unlock response overwrote newer locked UI | Medium; verified VM red-green | Monotonic status generation ignores stale async results; disable cloud UI immediately on code change. |
| Unbounded browser status/API requests could stall controls | Medium; verified VM status timeout | Bounded 6s status, 10s fictional/example/sample, 48s live request (backend budget + provider deadline). Offline examples/synthetic samples no longer trigger quota status refresh. |

Local provider mock tests exercise valid translation/speech, unavailable quota, consent/auth, and cap (unchanged 30). Exact cap is an atomic conditional D1 SQL update; no production schema changes. A provider timeout still consumes the reserved request. Browser deadlines fail safe and perform no automatic retries. No user data layer, telemetry or analytics introduced. Real distributed performance, device audio UX, and provider-dependent latency/availability remain unmeasured; zero-cost reviewer demo is not production multi-tenant service.

Bounded benchmark: `node scripts/local-reliability-bench.mjs` (Node in-memory Worker interface, SQLite, deterministic synthetic 3ms provider delay). 50/50 public fixture HTTP-like requests (concurrency 5), no mock or external calls; p50 2.28 ms, p95 13.90 ms. 40 simulated authorized requests (concurrency 8), exactly 30 mocked provider calls and 10 quota-limit 429s; p50 7.84 ms, p95 17.47 ms. These are single-run synthetic local measurements, not actual Cloudflare/Sarvam end-to-end latency or capacity claims. No production load testing.

## Deployment verification (Dec 28)
Hardened reviewer Worker deployed at the unchanged URL, version c9206e54. Five static assets anonymously returned HTTP 200 and exact source byte matches. Both fictional examples returned HTTP 200 with synthetic mode. Locked translation returned HTTP 401; D1 read-only budget before and after remained 6 used, 0 disabled, cap 30. Full 22-test suite and local bounded 40-request mock demonstrated exact cap independently; actual Sarvam model was not re-invoked to preserve judge credits. Historical provider recordings and prior live test evidence remain separate. The previous working Worker version 9479ab63 is the rollback reference.
