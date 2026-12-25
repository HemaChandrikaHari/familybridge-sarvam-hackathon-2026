# Architecture
Browser -> local server -> (optional, explicitly enabled) Sarvam
1. Browser input: choose direction; family note file or microphone; normalize short audio to 16 kHz mono PCM WAV.
2. POST /api/transcribe validates consent, language, canonical WAV and size before constructing multipart request to Saa​ras v4.
3. Editable source caption. Source edits clear previous translated output.
4. POST /api/translate validates consent and text; builds JSON to Sarvam Translate v1 with explicit direction. Response is plain text, never injected as HTML.
5. Copy/download only. No automatic delivery or account data. Audio object URL revoked on clear/import. 
6. Demo: POST /api/demo selects one of two static fictional source/translation pairs; provenance displayed. No provider.
7. Local server only binds 127.0.0.1, rejects non-loopback Host and other Origin, uses strict CSP; no API key in response. Fail closed on missing credit confirmation, authorization/payment/quota errors, or exhausted cap.

Optional reviewed-caption speech is a separate POST `/api/speak` to Bulbul v4 Flash, sharing the same capped provider and explicit consent. Returned WAV is bounded and header-validated; the browser creates and revokes local object URLs. Captions and generated voice are never auto-sent.

Hosted reviewer mode: `worker/worker.mjs` serves the same UI and reuses the shared Node-buffer-based `provider.mjs`. `QUOTA` is a dedicated D1 row updated atomically to reserve one of 30 lifetime calls before any outbound provider call. `REVIEWER_CODE` and `SARVAM_API_KEY` are runtime secrets, not source. Public fixture/audio routes are independent of live quota. Live mode requires matching origin, reviewer code, valid bounded input, and explicit consent.
