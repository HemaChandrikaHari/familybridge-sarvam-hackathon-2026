# FamilyBridge · Call Family More

A caption-first Telugu ↔ Hindi family voice-note translator for the Sarvam Year-End Hackathon. A busy family member can record or import a short note, check names/times in its transcript, translate into the recipient's language, edit the result and copy/download it, or optionally generate a spoken caption in a separate synthetic voice. No account, message automation, family-content database, or call interception. The hosted database only tracks anonymous request quota.

**Status:** public source and protected hosted reviewer release. Built from scratch on Dec 25, 2026. Offline example mode uses two manually written fictional examples; it is not a real API result. Actual Sarvam endpoints are implemented and their HTTP request contract tested with fixtures. A dedicated API key and existing free-credit balance were verified on Dec 25. Both speech→caption→translation directions and the optional spoken-caption endpoint were exercised against real Sarvam APIs. See [initial live QA evidence](docs/LIVE_QA_2026-12-25.md) and the [hosted reviewer QA](docs/HOSTED_QA_2026-12-25.md).

## Quickstart

Requires Node.js 22.13+ for the SQLite-backed security tests (Node 24 recommended); no package installation or paid cloud service is needed for offline mode.

```sh
npm test
npm start
```

Open http://127.0.0.1:4175. Try both sample directions. All example data is synthetic, local and clearly labeled. Optional speech is separately consented, never impersonates the original speaker, and is limited to 300 characters. For voice input, use the browser microphone or choose an audio file; the browser normalizes to mono 16 kHz PCM WAV. Review your source caption before live translation.

## Live Sarvam mode (disabled by default)

Only after the participant verifies the organizer's free hackathon credits in [Indus](https://indus.sarvam.ai/) and confirms there is no paid usage or overage risk, supply the key via a **local environment variable**, never paste it into chat, the browser frontend, or the repository. Set:

- `SARVAM_API_KEY`: the verified hackathon API key
- `SARVAM_FREE_CREDIT_CONFIRMED=1`: explicit operator gate

Then run `npm start`. Start with one synthetic audio note and a reviewed caption. A spoken-caption request uses the same cap. A session is capped at eight provider requests; no automatic retries, top-ups or fallthrough to another provider. A payment, access or quota error disables live processing. A restart clears the local cap: do not restart to bypass quota. This cap is not verification of billing; free-credit confirmation remains required. API keys stay server-side. Only explicit per-action consent allows an upload/transcript request or translation.

## Models and evidence

- [Saaras v4 speech-to-text](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe): short audio, explicit source `te-IN` or `hi-IN`, `transcribe` mode.
- [Sarvam Translate v1](https://docs.sarvam.ai/api-reference/text/translate-text): reviewed caption translated directly between the two languages, explicit formal mode.
- [Hackathon FAQ](https://www.sarvam.ai/year-end-hackathon/faq): at least one Sarvam product, solo allowed; final build cutoff midnight Dec 29–30 IST; final instructions announced separately. Track is Call Family More.

- [Bulbul v4 Flash](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/rest-api): optional spoken caption in a synthetic Telugu or Hindi voice, with explicit separate consent.

## Testing

`npm test`: seventeen deterministic tests: PCM validation, exact outbound request shapes via injected fetch, free-credit gate and cap, billing failure lockout, actual local HTTP app endpoints, hostile Host/cross-origin/content type rejection, speech consent/length/language/cap checks, invalid provider audio rejection. No external network.

Optional browser smoke: `npm run test:browser` with Playwright and its Chromium installed, or set `CHROMIUM_PATH` to a local Chromium binary. It visits both example directions in mobile and desktop views, checks offline labeling, caption invalidation and reset, and saves screenshots. The cloud machine's Chromium executable was missing, and one isolated official Playwright download attempt was refused (HTTP 403), so this browser-specific check could not run here. The JS source syntax and local HTTP entry point were verified. Hosted browser checks independently verified the public example, source link, live lock, local Telugu audio decode and stopped playback. Microphone capture on Hari’s physical device remains unverified. Live provider smoke covers synthetic speech only, not measured real-human recognition accuracy.

## Non-goals

No voice cloning, live call interception, personal messages, health or legal translation, automatic sharing, model quality claims, customer adoption or contest score guarantee. Review the transcript and translation carefully. Do not use for urgent or high-stakes advice. No social post, leaderboard update or final submission has been performed.

## Hosted reviewer demo

Hosted release: [FamilyBridge reviewer](https://familybridge-reviewer.harihemachandrika.workers.dev/). Public text examples and two explicitly fictional synthetic recordings are available without a code. A reviewer must obtain the separate private access code from the entrant, type it into the password field, and enable each consent checkbox before using Sarvam. The code stays in memory until the page is closed or locked. It is never included in source, URLs, browser storage or the API key.

This separate Worker uses the same provider adapter as local Node mode, with a Cloudflare D1 one-row **lifetime cap of 30 total attempted provider calls**. Each permitted call is reserved atomically immediately before contacting Sarvam; reservations persist across deployments and isolates. Provider authentication, credit or rate-limit rejections pause live mode globally; if D1 cannot reserve a slot, it fails closed. No reset endpoint, no auto-retry, no paid plan, no purchase. Public examples do not spend the provider quota. No family voice note, transcript, generated audio, reviewer-code or IP is stored in D1; only count and disabled flag.

Re-deploy on your own Cloudflare Free account using the sample `wrangler.reviewer-template.toml`. Replace the origin and D1 ID with your own values, create a fresh dedicated quota DB, initialize it once with `worker/schema.sql`, deploy, then securely set `REVIEWER_CODE` and `SARVAM_API_KEY` as Worker secrets. Do not publish the real configuration or secrets. Never reset this deployed database to avoid the cap.

Reviewer checklist: select a fictional example, verify the direction and editable output; unlock using the code, select a synthetic recording, consent and transcribe, review the transcript, consent and translate, review the translated caption, and optionally consent and synthesize it. Clear locally or lock when finished. The live UI shows remaining shared requests and explains unavailable/exhausted mode. See [Hosted safety tests](tests/reviewer.test.mjs).

## First-time user improvement (Dec 27)

The first reviewer successfully reached a translation but was unsure of the product's purpose and full workflow. The onboarding now explains a fictional family language-barrier scenario, offers a no-code/no-credit path to a sample and a separate live-message path, gives dynamic next-step guidance, and displays the original directly above the editable translation. The local HTTP/client-handler regression tests cover example, review, edit invalidation and reset without provider calls. A second independent human usability retest is still pending.

### Reviewer reliability release (Dec 28)
See PRD.md, CRD.md and SECURITY.md. The current reviewer source includes bounded provider response and request deadlines, fail-closed quota checks, and latest-wins reviewer status. 22/22 tests passed; deployed asset bytes and both public fictional examples verified, unauthorized translation denied. No new live provider calls or credits used in this release verification. Shared quota remains 30 lifetime requests.
